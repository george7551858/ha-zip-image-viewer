"""Comprehensive tests for ArchiveMediaManager, ArchiveMediaSource, security boundaries, repairs, and HTTP views."""

from __future__ import annotations

import io
import os
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock
import zipfile

from aiohttp import hdrs, web
from aiohttp.test_utils import make_mocked_request
from PIL import Image
import pytest
import rarfile

from homeassistant.components.media_player import (
    BrowseError,
    MediaClass,
    SearchMediaQuery,
)
from homeassistant.components.media_source.error import Unresolvable
from homeassistant.components.media_source.models import MediaSourceItem

from custom_components.archive_media import const as am_const, media_source as am_ms
from tests.conftest import make_png_bytes


def _item(hass: Any, identifier: str, domain: str = am_const.DOMAIN) -> MediaSourceItem:
    return MediaSourceItem(hass, domain, identifier, None)


async def test_browse_root_single_vs_multiple_folders_and_cover_depths(
    fake_hass: MagicMock, sample_media_tree: dict[str, Path], tmp_path: Path
) -> None:
    """Test single-root collapse, multi-root listing, cover_depth 0/1/2/3, and ancestor depth inheritance."""
    extra_root = tmp_path / "photos"
    extra_root.mkdir()
    (extra_root / "shot.jpg").write_bytes(make_png_bytes(400, 300, mode="RGB"))

    settings = am_ms.build_runtime_settings(
        data={
            am_const.CONF_NAME: "Archive Hub",
            am_const.CONF_FOLDERS: {
                "lib": {
                    am_const.CONF_LABEL: "Main Library",
                    am_const.CONF_PATH: str(sample_media_tree["root"]),
                    am_const.CONF_COVER_DEPTH: 1,
                    am_const.CONF_SHOW_IN_ROOT: True,
                },
                "photos": {
                    am_const.CONF_LABEL: "Photos",
                    am_const.CONF_PATH: str(extra_root),
                    am_const.CONF_COVER_DEPTH: 0,
                    am_const.CONF_SHOW_IN_ROOT: True,
                },
                # Hidden rule overriding cover_depth=3 specifically for SeriesC
                "series_c_rule": {
                    am_const.CONF_PATH: str(sample_media_tree["series_c"]),
                    am_const.CONF_COVER_DEPTH: 3,
                    am_const.CONF_SHOW_IN_ROOT: False,
                },
            },
        }
    )
    mgr = am_ms.ArchiveMediaManager(fake_hass, settings)
    src = mgr.source

    # Multi-root lists only show_in_root=True folders ("Main Library" & "Photos")
    root_node = await src.async_browse_media(_item(fake_hass, ""))
    assert [c.title for c in root_node.children] == ["Main Library", "Photos"]
    # depth=0 on photos disables cover thumbnail
    assert root_node.children[1].thumbnail is None

    # Browse "lib": SeriesA has cover.png (depth 1 -> found), SeriesB has only CBZ (depth 1 -> None),
    # SeriesC inherits cover_depth=3 from series_c_rule -> finds Season1/01.png!
    lib_node = await src.async_browse_media(_item(fake_hass, "lib"))
    by_title = {c.title: c for c in lib_node.children}
    assert "cover.png" in (by_title["SeriesA"].thumbnail or "")
    assert by_title["SeriesB"].thumbnail is None
    assert "Season1/01.png" in (by_title["SeriesC"].thumbnail or "")

    # Increase lib cover_depth=2 -> SeriesB peeks inside Chapter_1.cbz!
    settings_d2 = am_ms.build_runtime_settings(
        data={
            am_const.CONF_FOLDERS: {
                "lib": {
                    am_const.CONF_PATH: str(sample_media_tree["root"]),
                    am_const.CONF_COVER_DEPTH: 2,
                    am_const.CONF_SHOW_IN_ROOT: True,
                }
            }
        }
    )
    mgr.apply_settings(settings_d2)
    # Single visible root collapses straight into lib
    collapsed = await src.async_browse_media(_item(fake_hass, ""))
    by_title_d2 = {c.title: c for c in collapsed.children}
    assert "Chapter_1.cbz/001.png" in (by_title_d2["SeriesB"].thumbnail or "")


async def test_archives_hidden_files_and_all_sort_modes(
    fake_hass: MagicMock, sample_media_tree: dict[str, Path]
) -> None:
    """Test CBZ/CBT natural page order, empty zip skipping, hidden files toggle, and all 4 sort orders."""
    # Touch deterministic mtimes on SeriesA, SeriesB, SeriesC
    os.utime(sample_media_tree["series_a"], (1000, 1000))
    os.utime(sample_media_tree["series_b"], (3000, 3000))
    os.utime(sample_media_tree["series_c"], (2000, 2000))

    for sort_mode, expected_dirs in (
        (am_const.SORT_NATURAL_ASC, ["SeriesA", "SeriesB", "SeriesC"]),
        (am_const.SORT_NATURAL_DESC, ["SeriesC", "SeriesB", "SeriesA"]),
        (am_const.SORT_MTIME_DESC, ["SeriesB", "SeriesC", "SeriesA"]),
        (am_const.SORT_MTIME_ASC, ["SeriesA", "SeriesC", "SeriesB"]),
    ):
        mgr = am_ms.ArchiveMediaManager(
            fake_hass,
            am_ms.build_runtime_settings(
                data={
                    am_const.CONF_FOLDERS: {"lib": str(sample_media_tree["root"])},
                    am_const.CONF_SORT_ORDER: sort_mode,
                }
            ),
        )
        browsed = await mgr.source.async_browse_media(_item(fake_hass, "lib"))
        assert [c.title for c in browsed.children] == expected_dirs

    # Inside SeriesA: software_bundle.zip (no images) and notes.txt must be omitted;
    # hidden_note.png omitted when show_hidden_files=False and included when True
    mgr_default = am_ms.ArchiveMediaManager(
        fake_hass,
        am_ms.build_runtime_settings(
            data={am_const.CONF_FOLDERS: {"lib": str(sample_media_tree["root"])}}
        ),
    )
    sa = await mgr_default.source.async_browse_media(_item(fake_hass, "lib/SeriesA"))
    titles_default = [c.title for c in sa.children]
    assert "software_bundle" not in titles_default
    assert "notes.txt" not in titles_default
    assert ".hidden_note.png" not in titles_default
    assert "Vol_01 [Special]" in titles_default
    assert "Vol_02" in titles_default

    # Pages inside CBZ are naturally sorted (1.png, 2.png, 10.png) without __MACOSX or .secret.png
    cbz_node = await mgr_default.source.async_browse_media(
        _item(fake_hass, "lib/SeriesA/Vol_01 [Special].cbz")
    )
    assert [c.title for c in cbz_node.children] == ["1.png", "2.png", "10.png"]

    # Enable show_hidden_files -> .hidden_note.png and sub/.secret.png appear, __MACOSX still excluded
    mgr_hidden = am_ms.ArchiveMediaManager(
        fake_hass,
        am_ms.build_runtime_settings(
            data={
                am_const.CONF_FOLDERS: {"lib": str(sample_media_tree["root"])},
                am_const.CONF_SHOW_HIDDEN: True,
                am_const.CONF_ENABLE_THUMBNAILS: False,
            }
        ),
    )
    sa_hidden = await mgr_hidden.source.async_browse_media(_item(fake_hass, "lib/SeriesA"))
    assert ".hidden_note.png" in [c.title for c in sa_hidden.children]
    # Thumbnails use /api/archive_media/item/ when enable_thumbnails=False
    assert "/api/archive_media/item/" in (sa_hidden.children[-1].thumbnail or "")

    cbz_hidden = await mgr_hidden.source.async_browse_media(
        _item(fake_hass, "lib/SeriesA/Vol_01 [Special].cbz")
    )
    assert [c.title for c in cbz_hidden.children] == [
        "1.png",
        "2.png",
        "10.png",
        ".secret.png",
    ]


async def test_security_boundaries_resolve_media_image_and_search(
    fake_hass: MagicMock, sample_media_tree: dict[str, Path], tmp_path: Path
) -> None:
    """Test path traversal, symlink escape, resolve_media, get_media_image, and search filtering."""
    outside_file = tmp_path / "outside_secret.png"
    outside_file.write_bytes(make_png_bytes(100, 100))
    escape_link = sample_media_tree["series_a"] / "escape_link.png"
    escape_link.symlink_to(outside_file)

    mgr = am_ms.ArchiveMediaManager(
        fake_hass,
        am_ms.build_runtime_settings(
            data={am_const.CONF_FOLDERS: {"lib": str(sample_media_tree["root"])}}
        ),
    )
    src = mgr.source

    # Invalid domain
    with pytest.raises(BrowseError):
        await src.async_browse_media(_item(fake_hass, "", domain="wrong"))
    with pytest.raises(Unresolvable):
        await src.async_resolve_media(_item(fake_hass, "lib/SeriesA/cover.png", domain="wrong"))
    assert await src.async_get_media_image(_item(fake_hass, "lib/SeriesA/cover.png", domain="wrong")) is None

    # Path traversal, leading slash, null byte, unknown folder, symlink escape
    for bad_id in (
        "/etc/passwd",
        "lib/../../outside_secret.png",
        "lib/SeriesA/\x00bad.png",
        "unknown_folder/a.png",
        "lib/SeriesA/escape_link.png",
        "lib/SeriesA/notes.txt",
        "lib/SeriesA",
        "lib/SeriesA/Vol_01 [Special].cbz/missing.png",
    ):
        with pytest.raises(Unresolvable):
            await src.async_resolve_media(_item(fake_hass, bad_id))

    # Browsing single image item on disk & inside archive
    img_disk = await src.async_browse_media(_item(fake_hass, "lib/SeriesA/cover.png"))
    assert img_disk.can_play is True and img_disk.media_class == MediaClass.IMAGE
    img_arc = await src.async_browse_media(
        _item(fake_hass, "lib/SeriesA/Vol_01 [Special].cbz/2.png")
    )
    assert img_arc.can_play is True and img_arc.title == "2.png"

    # Valid resolve_media (disk & archive) always returns /api/archive_media/item/
    play_disk = await src.async_resolve_media(_item(fake_hass, "lib/SeriesA/cover.png"))
    assert play_disk.url == "/api/archive_media/item/lib/SeriesA/cover.png"
    play_arc = await src.async_resolve_media(
        _item(fake_hass, "lib/SeriesA/Vol_01 [Special].cbz/2.png")
    )
    assert play_arc.url.startswith("/api/archive_media/item/lib/SeriesA/Vol_01%20%5BSpecial%5D.cbz/2.png")

    # async_get_media_image (disk, CBT archive, and missing returns None)
    mi_disk = await src.async_get_media_image(_item(fake_hass, "lib/SeriesA/cover.png"))
    assert mi_disk is not None and mi_disk.mime_type == "image/png"
    mi_cbt = await src.async_get_media_image(_item(fake_hass, "lib/SeriesA/Vol_02.cbt/p1.png"))
    assert mi_cbt is not None and len(mi_cbt.content) > 50
    assert await src.async_get_media_image(_item(fake_hass, "lib/SeriesA/missing.png")) is None

    # async_search_media: empty query, root search, filter by ALBUM, and search inside archive
    empty_s = await src.async_search_media(
        _item(fake_hass, ""), SearchMediaQuery(search_query="   ")
    )
    assert empty_s.result == []

    albums_only = await src.async_search_media(
        _item(fake_hass, ""),
        SearchMediaQuery(search_query="vol_", media_filter_classes=[MediaClass.ALBUM]),
    )
    assert {r.title for r in albums_only.result} == {"Vol_01 [Special]", "Vol_02"}

    in_cbz = await src.async_search_media(
        _item(fake_hass, "lib/SeriesA/Vol_01 [Special].cbz"),
        SearchMediaQuery(search_query="10"),
    )
    assert [r.title for r in in_cbz.result] == ["10.png"]


async def test_rar_handling_and_repairs_lifecycle(
    fake_hass: MagicMock, sample_media_tree: dict[str, Path], tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Test missing folder repairs creation/auto-clear and RAR tool missing repair issue."""
    unmounted = tmp_path / "unmounted_drive"
    mgr = am_ms.ArchiveMediaManager(
        fake_hass,
        am_ms.build_runtime_settings(
            data={
                am_const.CONF_FOLDERS: {
                    "ok": str(sample_media_tree["root"]),
                    "usb": str(unmounted),
                }
            }
        ),
    )

    await mgr.async_check_repairs()
    assert mgr.folder_status == {"ok": True, "usb": False}
    assert (am_const.DOMAIN, "folder_not_found_usb") in fake_hass._issue_reg.issues

    # Mount the folder -> rescan clears the repair issue automatically!
    unmounted.mkdir()
    await mgr.async_rescan_folders()
    assert mgr.folder_status == {"ok": True, "usb": True}
    assert (am_const.DOMAIN, "folder_not_found_usb") not in fake_hass._issue_reg.issues

    # Simulate CBR archive encountering RarCannotExec -> creates rar_tool_missing repair issue
    cbr_file = sample_media_tree["series_a"] / "issue1.cbr"
    cbr_file.write_bytes(b"Rar!\x1a\x07\x00dummy")

    def _raise_cannot_exec(*_args: Any, **_kwargs: Any) -> Any:
        raise rarfile.RarCannotExec("Cannot find working tool")

    monkeypatch.setattr(am_ms.rarfile, "RarFile", _raise_cannot_exec)
    assert mgr.get_cached_archive_images(cbr_file) == []
    await fake_hass.loop.create_task(_noop_coro())
    assert (am_const.DOMAIN, am_const.ISSUE_RAR_TOOL_MISSING) in fake_hass._issue_reg.issues

    # Simulate working RarFile
    png_bytes = make_png_bytes(120, 160)

    class _FakeRarInfo:
        def __init__(self, filename: str) -> None:
            self.filename = filename

        def is_dir(self) -> bool:
            return False

    class _FakeRarFile:
        def __init__(self, *_a: Any, **_kw: Any) -> None:
            pass

        def __enter__(self) -> _FakeRarFile:
            return self

        def __exit__(self, *_a: Any) -> None:
            return None

        def infolist(self) -> list[_FakeRarInfo]:
            return [_FakeRarInfo("page_02.png"), _FakeRarInfo("page_01.png")]

        def read(self, name: str) -> bytes:
            if name == "page_01.png":
                return png_bytes
            raise KeyError(name)

    cbr_ok = sample_media_tree["series_a"] / "issue2.cbr"
    cbr_ok.write_bytes(b"Rar!\x1a\x07\x00valid")
    monkeypatch.setattr(am_ms.rarfile, "RarFile", _FakeRarFile)
    assert mgr.get_cached_archive_images(cbr_ok) == ["page_01.png", "page_02.png"]
    assert am_ms._read_archive_entry_sync(cbr_ok, "page_01.png") == png_bytes


async def test_http_item_and_thumb_views_etag_304_webp_and_gif_fallback(
    fake_hass: MagicMock, sample_media_tree: dict[str, Path]
) -> None:
    """Test ArchiveMediaView and ArchiveMediaThumbView 200, ETag/304, WebP resize, GIF fallback, and 404s."""
    mgr = am_ms.ArchiveMediaManager(
        fake_hass,
        am_ms.build_runtime_settings(
            data={am_const.CONF_FOLDERS: {"lib": str(sample_media_tree["root"])}}
        ),
    )
    item_view = am_ms.ArchiveMediaView(fake_hass, mgr)
    thumb_view = am_ms.ArchiveMediaThumbView(fake_hass, mgr)

    # 1. Full-res archive entry GET -> 200 + ETag, followed by If-None-Match -> 304
    req1 = make_mocked_request("GET", "/api/archive_media/item/...")
    resp1 = await item_view.get(req1, "lib/SeriesA/Vol_01 [Special].cbz/1.png")
    assert resp1.status == 200
    assert resp1.content_type == "image/png"
    etag1 = resp1.headers[hdrs.ETAG]

    req_304 = make_mocked_request(
        "GET",
        "/api/archive_media/item/...",
        headers={hdrs.IF_NONE_MATCH: f"W/{etag1}"},
    )
    resp_304 = await item_view.get(req_304, "lib/SeriesA/Vol_01 [Special].cbz/1.png")
    assert resp_304.status == 304

    # 2. Disk image GET returns FileResponse
    resp_file = await item_view.get(req1, "lib/SeriesA/cover.png")
    assert isinstance(resp_file, web.FileResponse)

    # 3. Thumbnail view generates resized WebP <= 360px + supports 304
    t_resp = await thumb_view.get(req1, "lib/SeriesA/Vol_01 [Special].cbz/1.png")
    assert t_resp.status == 200
    assert t_resp.content_type == "image/webp"
    with Image.open(io.BytesIO(t_resp.body)) as im:
        assert im.format == "WEBP" and max(im.size) <= 360

    t_etag = t_resp.headers[hdrs.ETAG]
    t_req_304 = make_mocked_request(
        "GET", "/api/archive_media/thumb/...", headers={hdrs.IF_NONE_MATCH: t_etag}
    )
    assert (
        await thumb_view.get(t_req_304, "lib/SeriesA/Vol_01 [Special].cbz/1.png")
    ).status == 304

    # 4. Animated GIF falls back cleanly to raw image/gif without flattening animation
    gif_thumb = await thumb_view.get(req1, "lib/SeriesA/anim.gif")
    assert gif_thumb.status == 200
    assert gif_thumb.content_type == "image/gif"

    # 5. Security / missing / non-image paths return HTTPNotFound (404)
    for bad_path in (
        "lib/../outside.png",
        "lib/SeriesA/notes.txt",
        "lib/SeriesA/missing.png",
        "lib/SeriesA/Vol_01 [Special].cbz/nope.png",
        "lib/SeriesA/Vol_01 [Special].cbz/readme.txt",
    ):
        with pytest.raises(web.HTTPNotFound):
            await item_view.get(req1, bad_path)
        with pytest.raises(web.HTTPNotFound):
            await thumb_view.get(req1, bad_path)


async def test_lazy_async_get_media_source_hook(fake_hass: MagicMock) -> None:
    """Test Home Assistant's lazy async_get_media_source entry point."""
    source = await am_ms.async_get_media_source(fake_hass)
    assert source.domain == am_const.DOMAIN
    assert len(fake_hass.http.views) == 2


async def test_edge_cases_corrupt_archives_etag_thumbnails_and_search_branches(
    fake_hass: MagicMock, sample_media_tree: dict[str, Path], tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Cover edge cases: corrupt archives, ETag helpers, grayscale/disabled thumbs, cache eviction, and search scopes."""
    # Helper edge cases
    assert am_ms.get_active_rar_backend({}) is None
    norm = am_ms.normalize_folders_dict(
        {"  ": "/skip", "empty_dict": {}, "valid": str(sample_media_tree["root"])}
    )
    assert list(norm) == ["valid"]
    fallback_norm = am_ms.normalize_folders_dict(None, fallback_root=str(sample_media_tree["root"]))
    assert "library" in fallback_norm

    s_fallback = am_ms.build_runtime_settings(
        data={
            am_const.CONF_ROOT_DIR: str(sample_media_tree["root"]),
            am_const.CONF_SORT_ORDER: "invalid_sort",
            am_const.CONF_LIGHTBOX_SCOPE: "invalid_scope",
            am_const.CONF_READING_DIRECTION: "invalid_dir",
            am_const.CONF_FIT_MODE: "invalid_fit",
        }
    )
    assert s_fallback.sort_order == am_const.DEFAULT_SORT_ORDER
    assert s_fallback.lightbox_scope == am_const.DEFAULT_LIGHTBOX_SCOPE
    assert s_fallback.default_reading_direction == am_const.DEFAULT_READING_DIRECTION
    assert s_fallback.default_fit_mode == am_const.DEFAULT_FIT_MODE

    assert am_ms._is_invalid_or_hidden_archive_entry("") is True
    assert am_ms._is_invalid_or_hidden_archive_entry("/abs.png") is True
    assert am_ms._is_invalid_or_hidden_archive_entry("a/../b.png") is True

    assert am_ms._etag_matches("*", '"abc"') is True
    assert am_ms._etag_matches('"other", "abc"', 'W/"abc"') is True
    assert am_ms._etag_matches('"nope"', '"abc"') is False

    # Grayscale mode thumbnail + corrupt bytes + HAS_PILLOW=False fallback
    gray_buf = io.BytesIO()
    Image.new("L", (400, 400), 128).save(gray_buf, format="PNG")
    gray_webp = am_ms._generate_webp_thumbnail(gray_buf.getvalue(), 200)
    assert gray_webp is not None
    assert am_ms._generate_webp_thumbnail(b"not_an_image", 200) is None

    monkeypatch.setattr(am_ms, "HAS_PILLOW", False)
    assert am_ms._generate_webp_thumbnail(gray_buf.getvalue(), 200) is None
    monkeypatch.setattr(am_ms, "HAS_PILLOW", True)

    # Corrupt CBZ returns [] gracefully
    bad_cbz = sample_media_tree["series_a"] / "corrupt.cbz"
    bad_cbz.write_bytes(b"not a valid zip file")

    missing_root = tmp_path / "gone_dir"
    mgr = am_ms.ArchiveMediaManager(
        fake_hass,
        am_ms.build_runtime_settings(
            data={
                am_const.CONF_FOLDERS: {
                    "lib": str(sample_media_tree["root"]),
                    "gone": str(missing_root),
                },
                am_const.CONF_ENABLE_THUMBNAILS: False,
            }
        ),
    )
    assert mgr.get_cached_archive_images(bad_cbz) == []

    # Listener add + unsubscribe
    hits: list[int] = []
    unsub = mgr.add_listener(lambda: hits.append(1))
    mgr.notify_listeners()
    assert len(hits) == 1
    unsub()
    mgr.notify_listeners()
    assert len(hits) == 1

    # get_thumbnail_sync with enable_thumbnails=False serves raw fallback, and second call hits cache
    raw_body, raw_mime, _ = mgr.get_thumbnail_sync(
        "lib/SeriesA/cover.png", sample_media_tree["cover"], None, "image/png"
    )
    raw_body2, _, _ = mgr.get_thumbnail_sync(
        "lib/SeriesA/cover.png", sample_media_tree["cover"], None, "image/png"
    )
    assert raw_body == raw_body2
    assert raw_mime == "image/png" and len(raw_body) > 50
    assert mgr.thumb_cache_count == 1
    assert mgr.source._validate_identifier_parts("") == []
    mgr._schedule_notify_listeners()
    await fake_hass.loop.create_task(_noop_coro())

    # Populate archive cache & test stale repair issue deletion + cache shrinking + clear_all_issues
    fake_hass._issue_reg.issues[(am_const.DOMAIN, "folder_not_found_stale_old")] = {}
    await mgr.async_check_repairs()
    assert (am_const.DOMAIN, "folder_not_found_stale_old") not in fake_hass._issue_reg.issues
    assert (am_const.DOMAIN, "folder_not_found_gone") in fake_hass._issue_reg.issues

    mgr.apply_settings(
        am_ms.build_runtime_settings(
            data={
                am_const.CONF_FOLDERS: {"lib": str(sample_media_tree["root"])},
                am_const.CONF_THUMBNAIL_SIZE: 240,
                am_const.CONF_ARCHIVE_CACHE_SIZE: 64,
            }
        )
    )
    assert mgr.thumb_cache_count == 0
    mgr.clear_all_issues()
    assert fake_hass._issue_reg.issues == {}

    # Browse errors: traversal -> BrowseError, missing root folder -> BrowseError, unsupported disk file -> BrowseError
    src = mgr.source
    mgr.apply_settings(
        am_ms.build_runtime_settings(
            data={
                am_const.CONF_FOLDERS: {
                    "lib": str(sample_media_tree["root"]),
                    "gone": str(missing_root),
                }
            }
        )
    )
    for err_id in ("lib/../outside", "gone", "lib/SeriesA/notes.txt"):
        with pytest.raises(BrowseError):
            await src.async_browse_media(_item(fake_hass, err_id))

    # Search branches: wrong domain, directory match, scoped subfolder search, image item search, unknown folder search
    with pytest.raises(BrowseError):
        await src.async_search_media(
            _item(fake_hass, "", domain="other"), SearchMediaQuery(search_query="a")
        )

    dir_hits = await src.async_search_media(
        _item(fake_hass, ""), SearchMediaQuery(search_query="series")
    )
    assert len(dir_hits.result) >= 3

    scoped_hits = await src.async_search_media(
        _item(fake_hass, "lib/SeriesA"), SearchMediaQuery(search_query="extra")
    )
    assert [r.title for r in scoped_hits.result] == ["extra.png"]

    assert (
        await src.async_search_media(
            _item(fake_hass, "lib/SeriesA/Vol_01 [Special].cbz/1.png"),
            SearchMediaQuery(search_query="1"),
        )
    ).result == []
    assert (
        await src.async_search_media(
            _item(fake_hass, "unknown_id/foo"),
            SearchMediaQuery(search_query="1"),
        )
    ).result == []

    # HTTP views: directory path on ThumbView -> 404; RarCannotExec on ItemView & ThumbView -> 404
    req = make_mocked_request("GET", "/api/archive_media/thumb/...")
    item_view = am_ms.ArchiveMediaView(fake_hass, mgr)
    thumb_view = am_ms.ArchiveMediaThumbView(fake_hass, mgr)

    with pytest.raises(web.HTTPNotFound):
        await thumb_view.get(req, "lib/SeriesA")

    cbr_broken = sample_media_tree["series_a"] / "broken_tool.cbr"
    cbr_broken.write_bytes(b"Rar!")

    def _fail_rar(*_a: Any, **_kw: Any) -> Any:
        raise rarfile.RarCannotExec("no unrar")

    monkeypatch.setattr(am_ms.rarfile, "RarFile", _fail_rar)
    with pytest.raises(web.HTTPNotFound):
        await item_view.get(req, "lib/SeriesA/broken_tool.cbr/01.png")
    with pytest.raises(web.HTTPNotFound):
        await thumb_view.get(req, "lib/SeriesA/broken_tool.cbr/01.png")


async def _noop_coro() -> None:
    return None
