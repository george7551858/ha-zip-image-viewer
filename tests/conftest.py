"""Shared pytest fixtures for Zip Image Viewer tests."""

from __future__ import annotations

import homeassistant  # noqa: F401 — ensure HA installs probatio-as-voluptuous first

import asyncio
import io
import tarfile
from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock, MagicMock
import zipfile

from PIL import Image
import pytest

from custom_components.zip_image_viewer import media_source as ziv_ms


def make_png_bytes(
    width: int = 640,
    height: int = 900,
    color: tuple[int, int, int, int] = (40, 120, 220, 255),
    mode: str = "RGBA",
) -> bytes:
    """Create valid PNG bytes in memory."""
    buf = io.BytesIO()
    img_color = color if mode == "RGBA" else color[:3]
    Image.new(mode, (width, height), img_color).save(buf, format="PNG")
    return buf.getvalue()


def make_animated_gif_bytes() -> bytes:
    """Create a 2-frame animated GIF in memory."""
    buf = io.BytesIO()
    f1 = Image.new("RGB", (64, 64), (255, 0, 0))
    f2 = Image.new("RGB", (64, 64), (0, 0, 255))
    f1.save(buf, format="GIF", save_all=True, append_images=[f2], duration=100, loop=0)
    return buf.getvalue()


@pytest.fixture
def sample_media_tree(tmp_path: Path) -> dict[str, Path]:
    """Create a realistic media tree with folders, cover, CBZ, CBT, GIF, and non-image files."""
    root = tmp_path / "library"
    root.mkdir()

    series_a = root / "SeriesA"
    series_a.mkdir()
    portrait_png = make_png_bytes(600, 900, (30, 140, 240, 255), mode="RGBA")
    rgb_png = make_png_bytes(500, 700, (200, 80, 40, 255), mode="RGB")

    (series_a / "cover.png").write_bytes(portrait_png)
    (series_a / "extra.png").write_bytes(rgb_png)
    (series_a / "anim.gif").write_bytes(make_animated_gif_bytes())
    (series_a / "notes.txt").write_text("ignore me", encoding="utf-8")
    (series_a / ".hidden_note.png").write_bytes(rgb_png)

    # CBZ archive with out-of-order natural names & __MACOSX junk
    cbz_path = series_a / "Vol_01 [Special].cbz"
    with zipfile.ZipFile(cbz_path, "w") as zf:
        zf.writestr("10.png", rgb_png)
        zf.writestr("2.png", portrait_png)
        zf.writestr("1.png", portrait_png)
        zf.writestr("sub/.secret.png", rgb_png)
        zf.writestr("__MACOSX/._1.png", b"junk")
        zf.writestr("readme.txt", b"not an image")

    # Empty/non-image ZIP (like WindowsSupport.zip) that should be skipped when browsing
    empty_zip = series_a / "software_bundle.zip"
    with zipfile.ZipFile(empty_zip, "w") as zf:
        zf.writestr("setup.exe", b"binary")

    # CBT (tar) archive
    cbt_path = series_a / "Vol_02.cbt"
    with tarfile.open(cbt_path, "w") as tf:
        for name, payload in (
            ("p2.png", rgb_png),
            ("p1.png", portrait_png),
            (".dot.png", rgb_png),
        ):
            info = tarfile.TarInfo(name=name)
            info.size = len(payload)
            tf.addfile(info, io.BytesIO(payload))

    # Subfolder without direct images (tests depth=2 peeking into child archive)
    series_b = root / "SeriesB"
    series_b.mkdir()
    cbz_b = series_b / "Chapter_1.cbz"
    with zipfile.ZipFile(cbz_b, "w") as zf:
        zf.writestr("001.png", rgb_png)

    # Subfolder with nested subdir cover (tests depth=3 recursion)
    series_c = root / "SeriesC"
    nested_c = series_c / "Season1"
    nested_c.mkdir(parents=True)
    (nested_c / "01.png").write_bytes(rgb_png)

    return {
        "root": root,
        "series_a": series_a,
        "series_b": series_b,
        "series_c": series_c,
        "cbz": cbz_path,
        "cbt": cbt_path,
        "empty_zip": empty_zip,
        "cover": series_a / "cover.png",
        "gif": series_a / "anim.gif",
    }


@pytest.fixture
async def fake_hass(monkeypatch: pytest.MonkeyPatch) -> MagicMock:
    """Create a lightweight mocked HomeAssistant instance with real event loop & registries."""
    loop = asyncio.get_running_loop()
    hass = MagicMock()
    hass.loop = loop
    hass.data = {}
    hass.config.language = "zh-Hant"

    async def _async_add_executor_job(func: Any, *args: Any) -> Any:
        return func(*args)

    hass.async_add_executor_job = _async_add_executor_job
    hass.async_create_task = lambda coro: loop.create_task(coro)

    # HTTP mock
    hass.http = MagicMock()
    hass.http.views = []
    hass.http.register_view = lambda view: hass.http.views.append(view)
    hass.http.async_register_static_paths = AsyncMock()

    # Services mock
    registered_services: dict[tuple[str, str], Any] = {}
    hass.services = MagicMock()
    hass.services.registered = registered_services
    hass.services.has_service = (
        lambda domain, srv: (domain, srv) in registered_services
    )
    hass.services.async_register = (
        lambda domain, srv, handler: registered_services.__setitem__(
            (domain, srv), handler
        )
    )

    # Config entries mock
    entries_store: dict[str, Any] = {}
    hass.config_entries = MagicMock()
    hass.config_entries._store = entries_store
    hass.config_entries.async_entries = lambda domain=None: [
        e for e in entries_store.values() if domain is None or e.domain == domain
    ]
    hass.config_entries.async_get_known_entry = lambda eid: entries_store[eid]
    hass.config_entries.async_forward_entry_setups = AsyncMock(return_value=True)
    hass.config_entries.async_unload_platforms = AsyncMock(return_value=True)
    hass.config_entries.flow = MagicMock()
    hass.config_entries.flow.async_init = AsyncMock()

    def _update_entry(entry: Any, **kwargs: Any) -> bool:
        if "title" in kwargs:
            entry.title = kwargs["title"]
        if "data" in kwargs:
            entry.data = kwargs["data"]
        if "options" in kwargs:
            entry.options = kwargs["options"]
        return True

    hass.config_entries.async_update_entry = MagicMock(side_effect=_update_entry)

    # Patch async_sign_path to deterministic test signature
    monkeypatch.setattr(
        ziv_ms,
        "async_sign_path",
        lambda _hass, url, _exp: f"{url}?authSig=test_token",
    )

    # Patch issue_registry with an in-memory fake registry
    fake_issue_reg = MagicMock()
    fake_issue_reg.issues = {}

    def _create_issue(
        _hass: Any, domain: str, issue_id: str, **kwargs: Any
    ) -> None:
        fake_issue_reg.issues[(domain, issue_id)] = kwargs

    def _delete_issue(_hass: Any, domain: str, issue_id: str) -> None:
        fake_issue_reg.issues.pop((domain, issue_id), None)

    monkeypatch.setattr(ziv_ms.ir, "async_get", lambda _h: fake_issue_reg)
    monkeypatch.setattr(ziv_ms.ir, "async_create_issue", _create_issue)
    monkeypatch.setattr(ziv_ms.ir, "async_delete_issue", _delete_issue)
    hass._issue_reg = fake_issue_reg

    return hass
