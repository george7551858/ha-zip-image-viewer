"""Media source implementation for browsing images inside CBZ/ZIP/CBR/RAR/CBT/TAR archives."""

from __future__ import annotations

from collections import OrderedDict
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import timedelta
import hashlib
from io import BytesIO
import logging
import mimetypes
from pathlib import Path, PurePosixPath
import re
import shutil
import sys
import tarfile
from typing import Any, override
from urllib.parse import quote
import zipfile

from aiohttp import hdrs, web
import rarfile

from homeassistant.components.http import HomeAssistantView
from homeassistant.components.http.auth import async_sign_path
from homeassistant.components.media_player import (
    CONTENT_AUTH_EXPIRY_TIME,
    BrowseError,
    MediaClass,
    MediaType,
    SearchMedia,
    SearchMediaQuery,
)
from homeassistant.components.media_source.error import Unresolvable
from homeassistant.components.media_source.models import (
    BrowseMediaSource,
    MediaSource,
    MediaSourceItem,
    PlayMedia,
)

try:
    from homeassistant.components.media_source.models import MediaImage
except ImportError:  # pragma: no cover — fallback for older Home Assistant cores

    @dataclass(slots=True)
    class MediaImage:  # type: ignore[no-redef]
        """Fallback MediaImage model for older Home Assistant releases."""

        content: bytes
        mime_type: str
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import issue_registry as ir

from .const import (
    API_ITEM_URL_PREFIX,
    API_THUMB_URL_PREFIX,
    ARCHIVE_EXTENSIONS,
    CONF_ARCHIVE_CACHE_SIZE,
    CONF_COVER_DEPTH,
    CONF_COVER_MAX_SUBDIRS,
    CONF_ENABLE_THUMBNAILS,
    CONF_FIT_MODE,
    CONF_FOLDERS,
    CONF_LABEL,
    CONF_LIGHTBOX_SCOPE,
    CONF_NAME,
    CONF_PATH,
    CONF_PRELOAD_PAGES,
    CONF_READING_DIRECTION,
    CONF_ROOT_DIR,
    CONF_SHOW_HIDDEN,
    CONF_SHOW_IN_ROOT,
    CONF_SORT_ORDER,
    CONF_THUMBNAIL_SIZE,
    DEFAULT_ARCHIVE_CACHE_SIZE,
    DEFAULT_COVER_DEPTH,
    DEFAULT_COVER_MAX_SUBDIRS,
    DEFAULT_ENABLE_THUMBNAILS,
    DEFAULT_FIT_MODE,
    DEFAULT_LIGHTBOX_SCOPE,
    DEFAULT_NAME,
    DEFAULT_PRELOAD_PAGES,
    DEFAULT_READING_DIRECTION,
    DEFAULT_ROOT_DIR,
    DEFAULT_SHOW_HIDDEN,
    DEFAULT_SHOW_IN_ROOT,
    DEFAULT_SORT_ORDER,
    DEFAULT_THUMBNAIL_SIZE,
    DOMAIN,
    FIT_MODES,
    IMAGE_EXTENSIONS,
    ISSUE_FOLDER_NOT_FOUND_PREFIX,
    ISSUE_RAR_TOOL_MISSING,
    LIGHTBOX_SCOPES,
    MAX_COVER_CACHE,
    MAX_THUMB_CACHE,
    MIME_TYPE_OVERRIDES,
    RAR_EXTENSIONS,
    READING_DIRECTIONS,
    SEARCH_MAX_DEPTH,
    SEARCH_MAX_RESULTS,
    SORT_MTIME_ASC,
    SORT_MTIME_DESC,
    SORT_NATURAL_DESC,
    SORT_ORDERS,
    TAR_EXTENSIONS,
    ZIP_EXTENSIONS,
)

try:
    from PIL import Image, ImageOps

    HAS_PILLOW = True
except ImportError:
    Image = None  # type: ignore[assignment]
    ImageOps = None  # type: ignore[assignment]
    HAS_PILLOW = False

LOGGER = logging.getLogger(__name__)

_NATURAL_SORT_RE = re.compile(r"(\d+)")
_EXTRA_BIN_DIRS = ("/opt/homebrew/bin", "/usr/local/bin", "/usr/bin")
_RAR_BACKEND_CANDIDATES = (
    ("UNRAR_TOOL", "unrar"),
    ("UNAR_TOOL", "unar"),
    ("SEVENZIP_TOOL", "7z"),
    ("SEVENZIP2_TOOL", "7zz"),
)


def detect_rar_tools() -> dict[str, str | None]:
    """Detect available RAR extraction binaries and configure rarfile."""
    search_dirs = [str(Path(sys.executable).parent), *_EXTRA_BIN_DIRS]
    search_path = ":".join(search_dirs)
    detected: dict[str, str | None] = {}
    for attr, binary in _RAR_BACKEND_CANDIDATES:
        found = shutil.which(binary, path=search_path) or shutil.which(binary)
        detected[binary] = found
        if found:
            setattr(rarfile, attr, found)
    return detected


def get_active_rar_backend(detected: dict[str, str | None] | None = None) -> str | None:
    """Return the first detected RAR extraction backend name, or None."""
    tools = detected if detected is not None else detect_rar_tools()
    for _, binary in _RAR_BACKEND_CANDIDATES:
        if tools.get(binary):
            return binary
    return None


DETECTED_RAR_TOOLS = detect_rar_tools()


@dataclass(frozen=True, slots=True)
class FolderConfig:
    """Configuration for a single configured media folder."""

    path: Path
    label: str = ""
    cover_depth: int = DEFAULT_COVER_DEPTH
    show_in_root: bool = DEFAULT_SHOW_IN_ROOT

    def display_label(self, folder_id: str) -> str:
        """Return display label or fall back to folder_id."""
        return self.label.strip() or folder_id


@dataclass(frozen=True, slots=True)
class RuntimeSettings:
    """Normalized runtime settings for Zip Image Viewer."""

    name: str
    folders: dict[str, FolderConfig]
    sort_order: str = DEFAULT_SORT_ORDER
    lightbox_scope: str = DEFAULT_LIGHTBOX_SCOPE
    default_reading_direction: str = DEFAULT_READING_DIRECTION
    default_fit_mode: str = DEFAULT_FIT_MODE
    show_hidden_files: bool = DEFAULT_SHOW_HIDDEN
    enable_thumbnails: bool = DEFAULT_ENABLE_THUMBNAILS
    thumbnail_size: int = DEFAULT_THUMBNAIL_SIZE
    preload_pages: int = DEFAULT_PRELOAD_PAGES
    archive_cache_size: int = DEFAULT_ARCHIVE_CACHE_SIZE
    cover_max_subdirs: int = DEFAULT_COVER_MAX_SUBDIRS


def normalize_folders_dict(raw_folders: Mapping[str, Any] | None, fallback_root: str | None = None) -> dict[str, dict[str, Any]]:
    """Normalize raw folder entries (YAML or config entry) into serializable dicts."""
    normalized: dict[str, dict[str, Any]] = {}
    if raw_folders:
        for folder_id, entry in raw_folders.items():
            fid = str(folder_id).strip()
            if not fid:
                continue
            if isinstance(entry, str):
                normalized[fid] = {
                    CONF_LABEL: fid,
                    CONF_PATH: entry,
                    CONF_COVER_DEPTH: DEFAULT_COVER_DEPTH,
                    CONF_SHOW_IN_ROOT: DEFAULT_SHOW_IN_ROOT,
                }
            elif isinstance(entry, Mapping):
                path_val = str(entry.get(CONF_PATH, "")).strip()
                if not path_val:
                    continue
                label_val = str(entry.get(CONF_LABEL, "")).strip() or fid
                depth_val = int(entry.get(CONF_COVER_DEPTH, DEFAULT_COVER_DEPTH))
                depth_val = max(0, min(5, depth_val))
                show_val = bool(entry.get(CONF_SHOW_IN_ROOT, DEFAULT_SHOW_IN_ROOT))
                normalized[fid] = {
                    CONF_LABEL: label_val,
                    CONF_PATH: path_val,
                    CONF_COVER_DEPTH: depth_val,
                    CONF_SHOW_IN_ROOT: show_val,
                }
    elif fallback_root:
        root_str = str(fallback_root).strip()
        if root_str:
            fid = Path(root_str).name or "media"
            normalized[fid] = {
                CONF_LABEL: fid,
                CONF_PATH: root_str,
                CONF_COVER_DEPTH: DEFAULT_COVER_DEPTH,
                CONF_SHOW_IN_ROOT: DEFAULT_SHOW_IN_ROOT,
            }
    return normalized


def build_runtime_settings(
    data: Mapping[str, Any] | None = None,
    options: Mapping[str, Any] | None = None,
) -> RuntimeSettings:
    """Merge config entry data and options into RuntimeSettings."""
    merged: dict[str, Any] = {}
    if data:
        merged.update(data)
    if options:
        merged.update(options)

    name = str(merged.get(CONF_NAME, DEFAULT_NAME)).strip() or DEFAULT_NAME
    raw_folders = merged.get(CONF_FOLDERS)
    fallback_root = merged.get(CONF_ROOT_DIR)
    norm_folders = normalize_folders_dict(raw_folders, fallback_root=fallback_root)
    if not norm_folders and not raw_folders and not fallback_root:
        norm_folders = normalize_folders_dict(None, fallback_root=DEFAULT_ROOT_DIR)

    folders = {
        fid: FolderConfig(
            path=Path(cfg[CONF_PATH]),
            label=cfg[CONF_LABEL],
            cover_depth=cfg[CONF_COVER_DEPTH],
            show_in_root=cfg[CONF_SHOW_IN_ROOT],
        )
        for fid, cfg in norm_folders.items()
    }

    sort_order = str(merged.get(CONF_SORT_ORDER, DEFAULT_SORT_ORDER))
    if sort_order not in SORT_ORDERS:
        sort_order = DEFAULT_SORT_ORDER

    lightbox_scope = str(merged.get(CONF_LIGHTBOX_SCOPE, DEFAULT_LIGHTBOX_SCOPE))
    if lightbox_scope not in LIGHTBOX_SCOPES:
        lightbox_scope = DEFAULT_LIGHTBOX_SCOPE

    reading_dir = str(merged.get(CONF_READING_DIRECTION, DEFAULT_READING_DIRECTION))
    if reading_dir not in READING_DIRECTIONS:
        reading_dir = DEFAULT_READING_DIRECTION

    fit_mode = str(merged.get(CONF_FIT_MODE, DEFAULT_FIT_MODE))
    if fit_mode not in FIT_MODES:
        fit_mode = DEFAULT_FIT_MODE

    thumbnail_size = max(
        180, min(800, int(merged.get(CONF_THUMBNAIL_SIZE, DEFAULT_THUMBNAIL_SIZE)))
    )
    preload_pages = max(
        0, min(5, int(merged.get(CONF_PRELOAD_PAGES, DEFAULT_PRELOAD_PAGES)))
    )
    archive_cache_size = max(
        64,
        min(2048, int(merged.get(CONF_ARCHIVE_CACHE_SIZE, DEFAULT_ARCHIVE_CACHE_SIZE))),
    )
    cover_max_subdirs = max(
        1, min(20, int(merged.get(CONF_COVER_MAX_SUBDIRS, DEFAULT_COVER_MAX_SUBDIRS)))
    )

    return RuntimeSettings(
        name=name,
        folders=folders,
        sort_order=sort_order,
        lightbox_scope=lightbox_scope,
        default_reading_direction=reading_dir,
        default_fit_mode=fit_mode,
        show_hidden_files=bool(merged.get(CONF_SHOW_HIDDEN, DEFAULT_SHOW_HIDDEN)),
        enable_thumbnails=bool(
            merged.get(CONF_ENABLE_THUMBNAILS, DEFAULT_ENABLE_THUMBNAILS)
        ),
        thumbnail_size=thumbnail_size,
        preload_pages=preload_pages,
        archive_cache_size=archive_cache_size,
        cover_max_subdirs=cover_max_subdirs,
    )


def _natural_sort_key(text: str) -> list[int | str]:
    """Return a natural sort key (e.g., 2.jpg before 10.jpg)."""
    return [
        int(part) if part.isdigit() else part.casefold()
        for part in _NATURAL_SORT_RE.split(text)
    ]


def _guess_image_mime(filename: str) -> str | None:
    """Return MIME type for a supported image filename, or None."""
    suffix = Path(filename).suffix.lower()
    if suffix not in IMAGE_EXTENSIONS:
        return None
    if suffix in MIME_TYPE_OVERRIDES:
        return MIME_TYPE_OVERRIDES[suffix]
    mime_type, _ = mimetypes.guess_type(filename)
    return mime_type


def _is_archive_path(path: Path) -> bool:
    """Return True if path has a supported archive extension."""
    return path.suffix.lower() in ARCHIVE_EXTENSIONS


def _is_rar_path(path: Path) -> bool:
    """Return True if path is a RAR/CBR archive."""
    return path.suffix.lower() in RAR_EXTENSIONS


def _is_zip_path(path: Path) -> bool:
    """Return True if path is a ZIP/CBZ archive."""
    return path.suffix.lower() in ZIP_EXTENSIONS


def _is_tar_path(path: Path) -> bool:
    """Return True if path is a TAR/CBT archive."""
    return path.suffix.lower() in TAR_EXTENSIONS


def _is_invalid_or_hidden_archive_entry(
    entry_name: str, *, show_hidden: bool = False
) -> bool:
    """Return True if an archive entry is unsafe, macOS metadata, or hidden."""
    if not entry_name or "\x00" in entry_name or entry_name.startswith("/"):
        return True
    norm = entry_name.replace("\\", "/")
    parts = PurePosixPath(norm).parts
    if not parts:
        return True
    if any(part in ("..", ".") for part in parts):
        return True
    if parts[0] == "__MACOSX":
        return True
    if not show_hidden and any(part.startswith(".") for part in parts):
        return True
    return False


def _build_item_url(identifier: str) -> str:
    """Build a percent-encoded relative API URL for an original item."""
    encoded = quote(identifier, safe="/")
    return f"{API_ITEM_URL_PREFIX}/{encoded}"


def _build_thumb_url(identifier: str) -> str:
    """Build a percent-encoded relative API URL for a thumbnail."""
    encoded = quote(identifier, safe="/")
    return f"{API_THUMB_URL_PREFIX}/{encoded}"


def _make_etag(*parts: object) -> str:
    """Build a strong quoted HTTP ETag from stable parts."""
    digest = hashlib.sha256("|".join(str(p) for p in parts).encode("utf-8")).hexdigest()[:24]
    return f'"{digest}"'


def _etag_matches(header_value: str | None, etag: str) -> bool:
    """Return True if an If-None-Match header matches the given ETag."""
    if not header_value:
        return False
    target = etag.strip()
    if target.startswith("W/"):
        target = target[2:].strip()
    for candidate in header_value.split(","):
        token = candidate.strip()
        if token == "*":
            return True
        if token.startswith("W/"):
            token = token[2:].strip()
        if token == target:
            return True
    return False


def _generate_webp_thumbnail(raw_bytes: bytes, max_size: int) -> bytes | None:
    """Convert raw image bytes into a resized WebP thumbnail, or None to fallback."""
    if not HAS_PILLOW or Image is None or ImageOps is None:
        return None
    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            if getattr(img, "is_animated", False):
                return None
            img = ImageOps.exif_transpose(img)
            if img.mode in ("RGBA", "LA") or (
                img.mode == "P" and "transparency" in img.info
            ):
                img = img.convert("RGBA")
            elif img.mode != "RGB":
                img = img.convert("RGB")
            img.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
            out = BytesIO()
            img.save(out, format="WEBP", quality=80, method=4)
            return out.getvalue()
    except Exception as err:  # noqa: BLE001
        LOGGER.debug("Thumbnail generation failed, falling back to raw bytes: %s", err)
        return None


def _sort_entries(
    items: list[tuple[BrowseMediaSource, int]], sort_order: str
) -> list[BrowseMediaSource]:
    """Sort (BrowseMediaSource, mtime_ns) tuples according to sort_order."""
    if sort_order == SORT_NATURAL_DESC:
        items.sort(key=lambda pair: _natural_sort_key(pair[0].title), reverse=True)
    elif sort_order == SORT_MTIME_DESC:
        items.sort(key=lambda pair: _natural_sort_key(pair[0].title))
        items.sort(key=lambda pair: pair[1], reverse=True)
    elif sort_order == SORT_MTIME_ASC:
        items.sort(key=lambda pair: _natural_sort_key(pair[0].title))
        items.sort(key=lambda pair: pair[1])
    else:
        items.sort(key=lambda pair: _natural_sort_key(pair[0].title))
    return [pair[0] for pair in items]


def _read_archive_entry_sync(archive_path: Path, entry_name: str) -> bytes:
    """Read raw bytes of a single entry from a ZIP/CBZ, RAR/CBR, or TAR/CBT archive."""
    if _is_rar_path(archive_path):
        with rarfile.RarFile(archive_path, "r") as rf:
            return rf.read(entry_name)
    if _is_tar_path(archive_path):
        with tarfile.open(archive_path, "r:*") as tf:
            member = tf.getmember(entry_name)
            if not member.isfile():
                raise KeyError(entry_name)
            extracted = tf.extractfile(member)
            if extracted is None:
                raise KeyError(entry_name)
            return extracted.read()
    with zipfile.ZipFile(archive_path, "r") as zf:
        return zf.read(entry_name)


class ZipImageViewerManager:
    """Singleton state manager backing ZipImageViewerSource, views, sensors, and buttons."""

    def __init__(self, hass: HomeAssistant, settings: RuntimeSettings) -> None:
        """Initialize the Zip Image Viewer manager."""
        self.hass = hass
        self.settings = settings
        self.entry_id: str | None = None
        self.rar_tools: dict[str, str | None] = detect_rar_tools()
        self.rar_backend: str | None = get_active_rar_backend(self.rar_tools)
        self.folder_status: dict[str, bool] = {}

        # Cache: (archive path str, show_hidden) -> (mtime_ns, size, sorted_image_entries)
        self._archive_cache: OrderedDict[
            tuple[str, bool], tuple[int, int, list[str]]
        ] = OrderedDict()
        # Cache: (folder_id, dir_path str, depth, show_hidden, max_subdirs) -> (mtime_ns, cover_id)
        self._cover_cache: OrderedDict[
            tuple[str, str, int, bool, int], tuple[int, str | None]
        ] = OrderedDict()
        # Cache: (identifier, thumb_size) -> (mtime_ns, size, body, content_type, etag)
        self._thumb_cache: OrderedDict[
            tuple[str, int], tuple[int, int, bytes, str, str]
        ] = OrderedDict()

        self._depth_rules: list[tuple[Path, int]] = []
        self._listeners: list[Callable[[], None]] = []
        self._rar_issue_reported = False

        self.source = ZipImageViewerSource(hass, self)
        self.apply_settings(settings)

    def add_listener(self, listener: Callable[[], None]) -> Callable[[], None]:
        """Register a listener invoked when manager state or cache counts change."""
        self._listeners.append(listener)

        def _remove() -> None:
            if listener in self._listeners:
                self._listeners.remove(listener)

        return _remove

    def notify_listeners(self) -> None:
        """Notify registered entity listeners on the event loop."""
        for listener in list(self._listeners):
            listener()

    def _schedule_notify_listeners(self) -> None:
        """Schedule listener updates safely from an executor thread."""
        self.hass.loop.call_soon_threadsafe(self.notify_listeners)

    def _report_rar_tool_missing(self) -> None:
        """Create a localized repair issue when a RAR/CBR archive lacks an extractor."""
        if self._rar_issue_reported:
            return
        self._rar_issue_reported = True

        def _create() -> None:
            ir.async_create_issue(
                self.hass,
                DOMAIN,
                ISSUE_RAR_TOOL_MISSING,
                is_fixable=False,
                severity=ir.IssueSeverity.WARNING,
                translation_key="rar_tool_missing",
            )

        self.hass.loop.call_soon_threadsafe(_create)

    def _recompute_depth_rules(self) -> None:
        """Recompute deepest-first cover_depth inheritance rules."""
        rules: list[tuple[Path, int]] = []
        for cfg in self.settings.folders.values():
            try:
                resolved = cfg.path.resolve()
            except OSError:
                resolved = cfg.path
            rules.append((resolved, cfg.cover_depth))
        rules.sort(key=lambda item: len(item[0].parts), reverse=True)
        self._depth_rules = rules

    def apply_settings(
        self, settings: RuntimeSettings, entry_id: str | None = None
    ) -> None:
        """Apply updated runtime settings without recreating the MediaSource singleton."""
        old_thumb_size = self.settings.thumbnail_size if hasattr(self, "settings") else None
        self.settings = settings
        if entry_id is not None:
            self.entry_id = entry_id
        self.source.name = settings.name
        self._recompute_depth_rules()
        self._cover_cache.clear()
        if old_thumb_size != settings.thumbnail_size:
            self._thumb_cache.clear()
        while len(self._archive_cache) > settings.archive_cache_size:
            self._archive_cache.popitem(last=False)
        self.notify_listeners()

    def clear_caches_sync(self) -> None:
        """Clear all in-memory archive, cover, and thumbnail caches."""
        self._archive_cache.clear()
        self._cover_cache.clear()
        self._thumb_cache.clear()

    async def async_clear_caches(self) -> None:
        """Clear all caches and notify listeners."""
        self.clear_caches_sync()
        self.notify_listeners()

    async def async_check_repairs(self) -> None:
        """Verify folder accessibility in executor and sync HA repair issues."""
        folders = dict(self.settings.folders)

        def _check() -> dict[str, bool]:
            statuses: dict[str, bool] = {}
            for fid, cfg in folders.items():
                try:
                    statuses[fid] = cfg.path.exists() and cfg.path.is_dir()
                except OSError:
                    statuses[fid] = False
            return statuses

        statuses = await self.hass.async_add_executor_job(_check)
        self.folder_status = statuses

        # Remove stale folder issues for deleted folder IDs
        issue_reg = ir.async_get(self.hass)
        valid_issue_ids = {f"{ISSUE_FOLDER_NOT_FOUND_PREFIX}{fid}" for fid in folders}
        for domain_key, issue_id in list(issue_reg.issues):
            if (
                domain_key == DOMAIN
                and issue_id.startswith(ISSUE_FOLDER_NOT_FOUND_PREFIX)
                and issue_id not in valid_issue_ids
            ):
                ir.async_delete_issue(self.hass, DOMAIN, issue_id)

        for fid, cfg in folders.items():
            issue_id = f"{ISSUE_FOLDER_NOT_FOUND_PREFIX}{fid}"
            if statuses.get(fid):
                ir.async_delete_issue(self.hass, DOMAIN, issue_id)
            else:
                ir.async_create_issue(
                    self.hass,
                    DOMAIN,
                    issue_id,
                    is_fixable=False,
                    severity=ir.IssueSeverity.WARNING,
                    translation_key="folder_not_found",
                    translation_placeholders={
                        "folder_id": fid,
                        "path": str(cfg.path),
                    },
                )

        # Refresh RAR backend detection and clear issue if backend is now available
        self.rar_tools = await self.hass.async_add_executor_job(detect_rar_tools)
        self.rar_backend = get_active_rar_backend(self.rar_tools)
        if self.rar_backend:
            self._rar_issue_reported = False
            ir.async_delete_issue(self.hass, DOMAIN, ISSUE_RAR_TOOL_MISSING)

        self.notify_listeners()

    async def async_rescan_folders(self) -> None:
        """Clear caches and re-check configured folders and repairs."""
        self.clear_caches_sync()
        await self.async_check_repairs()

    def clear_all_issues(self) -> None:
        """Remove all Zip Image Viewer repair issues (used on unload)."""
        issue_reg = ir.async_get(self.hass)
        for domain_key, issue_id in list(issue_reg.issues):
            if domain_key == DOMAIN:
                ir.async_delete_issue(self.hass, DOMAIN, issue_id)

    @property
    def archive_cache_count(self) -> int:
        """Return number of cached archive indexes."""
        return len(self._archive_cache)

    @property
    def cover_cache_count(self) -> int:
        """Return number of cached folder covers."""
        return len(self._cover_cache)

    @property
    def thumb_cache_count(self) -> int:
        """Return number of cached WebP thumbnails."""
        return len(self._thumb_cache)

    @property
    def accessible_folder_count(self) -> int:
        """Return number of accessible configured folders."""
        return sum(1 for ok in self.folder_status.values() if ok)

    def get_effective_cover_depth(self, dir_path: Path, fallback: int) -> int:
        """Return cover_depth from the most specific configured ancestor folder."""
        try:
            resolved = dir_path.resolve()
        except OSError:
            return fallback
        for rule_path, rule_depth in self._depth_rules:
            if resolved == rule_path or resolved.is_relative_to(rule_path):
                return rule_depth
        return fallback

    def get_cached_archive_images(self, archive_path: Path) -> list[str]:
        """Return naturally sorted image entry names inside an archive (LRU cached)."""
        show_hidden = self.settings.show_hidden_files
        max_cache = self.settings.archive_cache_size

        try:
            stat = archive_path.stat()
        except OSError:
            return []

        try:
            resolved_path = archive_path.resolve()
        except OSError:
            resolved_path = archive_path
        cache_key = (str(resolved_path), show_hidden)
        cached = self._archive_cache.get(cache_key)
        if cached and cached[0] == stat.st_mtime_ns and cached[1] == stat.st_size:
            self._archive_cache.move_to_end(cache_key)
            return cached[2]

        images: list[str] = []
        try:
            if _is_zip_path(archive_path):
                with zipfile.ZipFile(archive_path, "r") as zf:
                    for info in zf.infolist():
                        if info.is_dir():
                            continue
                        entry_name = info.filename
                        if _is_invalid_or_hidden_archive_entry(
                            entry_name, show_hidden=show_hidden
                        ):
                            continue
                        if _guess_image_mime(entry_name) is not None:
                            images.append(entry_name)
            elif _is_rar_path(archive_path):
                with rarfile.RarFile(archive_path, "r") as rf:
                    for info in rf.infolist():
                        if info.is_dir():
                            continue
                        entry_name = info.filename
                        if _is_invalid_or_hidden_archive_entry(
                            entry_name, show_hidden=show_hidden
                        ):
                            continue
                        if _guess_image_mime(entry_name) is not None:
                            images.append(entry_name)
            elif _is_tar_path(archive_path):
                with tarfile.open(archive_path, "r:*") as tf:
                    for member in tf.getmembers():
                        if not member.isfile():
                            continue
                        entry_name = member.name
                        if _is_invalid_or_hidden_archive_entry(
                            entry_name, show_hidden=show_hidden
                        ):
                            continue
                        if _guess_image_mime(entry_name) is not None:
                            images.append(entry_name)
        except rarfile.RarCannotExec as err:
            LOGGER.warning("No RAR extraction tool available for %s: %s", archive_path, err)
            self._report_rar_tool_missing()
            return []
        except (
            zipfile.BadZipFile,
            rarfile.Error,
            tarfile.TarError,
            OSError,
            RuntimeError,
        ) as err:
            LOGGER.warning("Unable to read archive %s: %s", archive_path, err)
            return []

        images.sort(key=_natural_sort_key)

        self._archive_cache[cache_key] = (stat.st_mtime_ns, stat.st_size, images)
        self._archive_cache.move_to_end(cache_key)
        while len(self._archive_cache) > max_cache:
            self._archive_cache.popitem(last=False)

        return images

    def get_cached_folder_cover(
        self,
        folder_id: str,
        dir_path: Path,
        dir_identifier: str,
        depth: int,
    ) -> str | None:
        """Find a cover image identifier for a directory (LRU cached)."""
        if depth <= 0:
            return None

        show_hidden = self.settings.show_hidden_files
        max_subdirs = self.settings.cover_max_subdirs

        try:
            stat = dir_path.stat()
        except OSError:
            return None

        try:
            resolved_dir = dir_path.resolve()
        except OSError:
            resolved_dir = dir_path
        cache_key = (folder_id, str(resolved_dir), depth, show_hidden, max_subdirs)
        cached = self._cover_cache.get(cache_key)
        if cached and cached[0] == stat.st_mtime_ns:
            self._cover_cache.move_to_end(cache_key)
            return cached[1]

        cover_id = self._scan_folder_cover(
            folder_id, dir_path, dir_identifier, depth, show_hidden, max_subdirs
        )

        self._cover_cache[cache_key] = (stat.st_mtime_ns, cover_id)
        self._cover_cache.move_to_end(cache_key)
        while len(self._cover_cache) > MAX_COVER_CACHE:
            self._cover_cache.popitem(last=False)

        return cover_id

    def _scan_folder_cover(
        self,
        folder_id: str,
        dir_path: Path,
        dir_identifier: str,
        depth: int,
        show_hidden: bool,
        max_subdirs: int,
    ) -> str | None:
        """Scan a directory for its cover image, first image, or first archive cover."""
        if depth <= 0:
            return None

        try:
            entries = [
                e
                for e in dir_path.iterdir()
                if (show_hidden or not e.name.startswith(".")) and e.name != "__MACOSX"
            ]
        except OSError:
            return None

        images: list[Path] = []
        archives: list[Path] = []
        subdirs: list[Path] = []

        for entry in entries:
            try:
                if entry.is_file():
                    if _guess_image_mime(entry.name) is not None:
                        images.append(entry)
                    elif _is_archive_path(entry):
                        archives.append(entry)
                elif entry.is_dir():
                    subdirs.append(entry)
            except OSError:
                continue

        if images:
            images.sort(key=lambda p: _natural_sort_key(p.name))
            for img in images:
                if img.stem.casefold() == "cover":
                    return f"{dir_identifier}/{img.name}"
            return f"{dir_identifier}/{images[0].name}"

        if depth > 1 and archives:
            archives.sort(key=lambda p: _natural_sort_key(p.name))
            for arc in archives:
                arc_images = self.get_cached_archive_images(arc)
                if arc_images:
                    return f"{dir_identifier}/{arc.name}/{arc_images[0]}"

        if depth > 1 and subdirs:
            subdirs.sort(key=lambda p: _natural_sort_key(p.name))
            for sub in subdirs[:max_subdirs]:
                sub_cover = self.get_cached_folder_cover(
                    folder_id, sub, f"{dir_identifier}/{sub.name}", depth - 1
                )
                if sub_cover:
                    return sub_cover

        return None

    def get_thumbnail_sync(
        self,
        identifier: str,
        fs_path: Path,
        entry_name: str | None,
        mime_type: str,
    ) -> tuple[bytes, str, str]:
        """Return (bytes, content_type, etag) for a WebP thumbnail or raw fallback."""
        stat = fs_path.stat()
        thumb_size = self.settings.thumbnail_size
        cache_key = (identifier, thumb_size)

        cached = self._thumb_cache.get(cache_key)
        if cached and cached[0] == stat.st_mtime_ns and cached[1] == stat.st_size:
            self._thumb_cache.move_to_end(cache_key)
            return cached[2], cached[3], cached[4]

        if entry_name is not None:
            raw_bytes = _read_archive_entry_sync(fs_path, entry_name)
        else:
            raw_bytes = fs_path.read_bytes()

        if self.settings.enable_thumbnails:
            webp_bytes = _generate_webp_thumbnail(raw_bytes, thumb_size)
        else:
            webp_bytes = None

        if webp_bytes is not None:
            body = webp_bytes
            out_mime = "image/webp"
            etag = _make_etag("thumb", stat.st_mtime_ns, stat.st_size, entry_name or "", thumb_size)
        else:
            body = raw_bytes
            out_mime = mime_type
            etag = _make_etag("raw", stat.st_mtime_ns, stat.st_size, entry_name or "")

        self._thumb_cache[cache_key] = (
            stat.st_mtime_ns,
            stat.st_size,
            body,
            out_mime,
            etag,
        )
        self._thumb_cache.move_to_end(cache_key)
        while len(self._thumb_cache) > MAX_THUMB_CACHE:
            self._thumb_cache.popitem(last=False)

        return body, out_mime, etag

    def get_ws_config(self) -> dict[str, Any]:
        """Return frontend lightbox default configuration."""
        return {
            CONF_LIGHTBOX_SCOPE: self.settings.lightbox_scope,
            CONF_READING_DIRECTION: self.settings.default_reading_direction,
            CONF_FIT_MODE: self.settings.default_fit_mode,
            CONF_PRELOAD_PAGES: self.settings.preload_pages,
            CONF_NAME: self.settings.name,
        }


async def async_get_media_source(hass: HomeAssistant) -> ZipImageViewerSource:
    """Return the Zip Image Viewer source singleton (lazy media_source hook)."""
    manager: ZipImageViewerManager | None = hass.data.get(DOMAIN)
    if manager is None:
        settings = build_runtime_settings()
        manager = ZipImageViewerManager(hass, settings)
        hass.data[DOMAIN] = manager
        hass.http.register_view(ZipImageViewerView(hass, manager))
        hass.http.register_view(ZipImageViewerThumbView(hass, manager))
    return manager.source


class ZipImageViewerSource(MediaSource):
    """Provide local directories and CBZ/ZIP/CBR/RAR/CBT/TAR archives as media sources."""

    def __init__(self, hass: HomeAssistant, manager: ZipImageViewerManager) -> None:
        """Initialize the Zip Image Viewer media source."""
        super().__init__(DOMAIN)
        self.hass = hass
        self.manager = manager
        self.name = manager.settings.name

    def _visible_root_folders(self) -> list[tuple[str, FolderConfig]]:
        """Return configured folders that should appear at root level."""
        return [
            (folder_id, cfg)
            for folder_id, cfg in self.manager.settings.folders.items()
            if cfg.show_in_root
        ]

    def _validate_identifier_parts(self, identifier: str) -> list[str]:
        """Split and validate a relative POSIX identifier."""
        if not identifier:
            return []
        if "\x00" in identifier or identifier.startswith("/"):
            raise Unresolvable(
                translation_domain=DOMAIN,
                translation_key="invalid_identifier",
            )
        parts = [part for part in identifier.split("/") if part != ""]
        if any(part in (".", "..") for part in parts):
            raise Unresolvable(
                translation_domain=DOMAIN,
                translation_key="path_traversal_denied",
            )
        return parts

    def _ensure_within_root(self, root_dir: Path, target: Path) -> Path:
        """Ensure resolved target stays within root_dir."""
        resolved_root = root_dir.resolve()
        resolved_target = target.resolve()
        try:
            resolved_target.relative_to(resolved_root)
        except ValueError as err:
            raise Unresolvable(
                translation_domain=DOMAIN,
                translation_key="path_outside_root",
            ) from err
        return resolved_target

    def _parse_folder_and_parts(
        self, identifier: str
    ) -> tuple[str, FolderConfig, list[str]]:
        """Parse identifier into (folder_id, folder_config, relative_parts)."""
        parts = self._validate_identifier_parts(identifier)
        if not parts:
            raise Unresolvable(
                translation_domain=DOMAIN,
                translation_key="invalid_identifier",
            )
        folder_id = parts[0]
        folders = self.manager.settings.folders
        if folder_id not in folders:
            raise Unresolvable(
                translation_domain=DOMAIN,
                translation_key="unknown_folder",
                translation_placeholders={"folder_id": folder_id},
            )
        return folder_id, folders[folder_id], parts[1:]

    def resolve_identifier(self, identifier: str) -> tuple[Path, str | None]:
        """Resolve an identifier into (filesystem_path, archive_entry_or_none)."""
        _, folder_cfg, rel_parts = self._parse_folder_and_parts(identifier)
        root_dir = folder_cfg.path
        if not rel_parts:
            return self._ensure_within_root(root_dir, root_dir), None

        current = root_dir
        for idx, part in enumerate(rel_parts):
            current = current / part
            remaining = rel_parts[idx + 1 :]
            if current.is_file():
                resolved = self._ensure_within_root(root_dir, current)
                if _is_archive_path(resolved):
                    if not remaining:
                        return resolved, None
                    return resolved, "/".join(remaining)
                if not remaining:
                    return resolved, None
                raise Unresolvable(
                    translation_domain=DOMAIN,
                    translation_key="path_not_found",
                    translation_placeholders={"path": identifier},
                )
            if current.is_dir():
                self._ensure_within_root(root_dir, current)
                continue
            raise Unresolvable(
                translation_domain=DOMAIN,
                translation_key="path_not_found",
                translation_placeholders={"path": identifier},
            )

        return self._ensure_within_root(root_dir, current), None

    def _thumbnail_url(self, cover_id: str | None) -> str | None:
        """Build thumbnail URL respecting enable_thumbnails setting."""
        if not cover_id:
            return None
        if self.manager.settings.enable_thumbnails:
            return _build_thumb_url(cover_id)
        return _build_item_url(cover_id)

    def _sign_thumbnail(self, url: str) -> str:
        """Return a signed thumbnail URL (must be called on the event loop)."""
        return async_sign_path(
            self.hass,
            url,
            timedelta(seconds=CONTENT_AUTH_EXPIRY_TIME),
        )

    def _sign_browse_thumbnails(self, node: BrowseMediaSource) -> None:
        """Sign thumbnail URLs on a BrowseMediaSource tree (event loop)."""
        if node.thumbnail and node.thumbnail.startswith("/"):
            node.thumbnail = self._sign_thumbnail(node.thumbnail)
        if node.children:
            for child in node.children:
                if child.thumbnail and child.thumbnail.startswith("/"):
                    child.thumbnail = self._sign_thumbnail(child.thumbnail)

    @override
    async def async_resolve_media(self, item: MediaSourceItem) -> PlayMedia:
        """Resolve a media item to its full-resolution original URL."""
        if item.domain != self.domain:
            raise Unresolvable(
                translation_domain=DOMAIN,
                translation_key="unknown_domain",
            )

        def _resolve() -> tuple[str, str]:
            fs_path, entry_name = self.resolve_identifier(item.identifier)
            if entry_name is not None:
                images = self.manager.get_cached_archive_images(fs_path)
                if entry_name not in images:
                    raise Unresolvable(
                        translation_domain=DOMAIN,
                        translation_key="entry_not_found",
                        translation_placeholders={"entry": entry_name},
                    )
                mime_type = _guess_image_mime(entry_name)
                if not mime_type:
                    raise Unresolvable(
                        translation_domain=DOMAIN,
                        translation_key="unsupported_file_type",
                    )
                return _build_item_url(item.identifier), mime_type

            if not fs_path.is_file():
                raise Unresolvable(
                    translation_domain=DOMAIN,
                    translation_key="not_a_playable_file",
                )

            mime_type = _guess_image_mime(fs_path.name)
            if not mime_type:
                raise Unresolvable(
                    translation_domain=DOMAIN,
                    translation_key="unsupported_file_type",
                )
            return _build_item_url(item.identifier), mime_type

        url, mime_type = await self.hass.async_add_executor_job(_resolve)
        return PlayMedia(url=url, mime_type=mime_type)

    @override
    async def async_get_media_image(self, item: MediaSourceItem) -> MediaImage | None:
        """Return raw bytes for a single image item."""
        if item.domain != self.domain:
            return None

        def _fetch() -> MediaImage | None:
            try:
                fs_path, entry_name = self.resolve_identifier(item.identifier)
                if entry_name is not None:
                    mime_type = _guess_image_mime(entry_name)
                    if not mime_type:
                        return None
                    data = _read_archive_entry_sync(fs_path, entry_name)
                    return MediaImage(content=data, mime_type=mime_type)
                if not fs_path.is_file():
                    return None
                mime_type = _guess_image_mime(fs_path.name)
                if not mime_type:
                    return None
                return MediaImage(content=fs_path.read_bytes(), mime_type=mime_type)
            except (
                Unresolvable,
                KeyError,
                OSError,
                zipfile.BadZipFile,
                rarfile.Error,
                tarfile.TarError,
                RuntimeError,
            ) as err:
                LOGGER.debug("Failed to fetch media image %s: %s", item.identifier, err)
                return None

        return await self.hass.async_add_executor_job(_fetch)

    @override
    async def async_browse_media(self, item: MediaSourceItem) -> BrowseMediaSource:
        """Browse directories, archives, and images."""
        if item.domain != self.domain:
            raise BrowseError(
                translation_domain=DOMAIN,
                translation_key="unknown_domain",
            )

        try:
            result = await self.hass.async_add_executor_job(
                self._browse_sync, item.identifier
            )
        except Unresolvable as err:
            if err.translation_domain and err.translation_key:
                raise BrowseError(
                    translation_domain=err.translation_domain,
                    translation_key=err.translation_key,
                    translation_placeholders=err.translation_placeholders,
                ) from err
            raise BrowseError(str(err)) from err

        self._sign_browse_thumbnails(result)
        return result

    def _browse_sync(self, identifier: str) -> BrowseMediaSource:
        """Browse media synchronously (runs in executor)."""
        if not identifier:
            visible = self._visible_root_folders()
            if len(visible) == 1:
                only_id, _ = visible[0]
                return self._browse_folder_item(only_id)
            return self._browse_root()

        return self._browse_folder_item(identifier)

    def _browse_root(self) -> BrowseMediaSource:
        """List all configured top-level folders with show_in_root=True."""
        children: list[BrowseMediaSource] = []
        for folder_id, folder_cfg in self._visible_root_folders():
            folder_path = folder_cfg.path
            try:
                if not folder_path.exists() or not folder_path.is_dir():
                    continue
            except OSError:
                continue
            depth = self.manager.get_effective_cover_depth(
                folder_path, folder_cfg.cover_depth
            )
            cover_id = self.manager.get_cached_folder_cover(
                folder_id, folder_path, folder_id, depth
            )
            children.append(
                BrowseMediaSource(
                    domain=self.domain,
                    identifier=folder_id,
                    media_class=MediaClass.DIRECTORY,
                    media_content_type="",
                    title=folder_cfg.display_label(folder_id),
                    can_play=False,
                    can_expand=True,
                    thumbnail=self._thumbnail_url(cover_id),
                )
            )

        return BrowseMediaSource(
            domain=self.domain,
            identifier="",
            media_class=MediaClass.DIRECTORY,
            media_content_type="",
            title=self.manager.settings.name,
            can_play=False,
            can_expand=True,
            children_media_class=MediaClass.DIRECTORY,
            children=children,
        )

    def _browse_folder_item(self, identifier: str) -> BrowseMediaSource:
        """Browse a specific folder, archive, or image item."""
        folder_id, folder_cfg, rel_parts = self._parse_folder_and_parts(identifier)
        root_dir = folder_cfg.path
        try:
            exists_dir = root_dir.exists() and root_dir.is_dir()
        except OSError:
            exists_dir = False
        if not exists_dir:
            raise BrowseError(
                translation_domain=DOMAIN,
                translation_key="folder_not_found",
                translation_placeholders={
                    "folder_id": folder_id,
                    "path": str(root_dir),
                },
            )

        fs_path, entry_name = self.resolve_identifier(identifier)

        if entry_name is not None:
            mime_type = _guess_image_mime(entry_name)
            if not mime_type:
                raise BrowseError(
                    translation_domain=DOMAIN,
                    translation_key="unsupported_file_type",
                )
            return BrowseMediaSource(
                domain=self.domain,
                identifier=identifier,
                media_class=MediaClass.IMAGE,
                media_content_type=mime_type,
                title=PurePosixPath(entry_name).name,
                can_play=True,
                can_expand=False,
                thumbnail=self._thumbnail_url(identifier),
            )

        if fs_path.is_file() and _is_archive_path(fs_path):
            return self._browse_archive(identifier, fs_path)

        if fs_path.is_file():
            mime_type = _guess_image_mime(fs_path.name)
            if not mime_type:
                raise BrowseError(
                    translation_domain=DOMAIN,
                    translation_key="unsupported_file_type",
                )
            return BrowseMediaSource(
                domain=self.domain,
                identifier=identifier,
                media_class=MediaClass.IMAGE,
                media_content_type=mime_type,
                title=fs_path.name,
                can_play=True,
                can_expand=False,
                thumbnail=self._thumbnail_url(identifier),
            )

        visible_count = len(self._visible_root_folders())
        if not rel_parts and visible_count == 1:
            title = self.manager.settings.name
        elif not rel_parts:
            title = folder_cfg.display_label(folder_id)
        else:
            title = fs_path.name

        return self._browse_directory(
            folder_id, identifier, fs_path, title, folder_cfg.cover_depth
        )

    def _browse_archive(
        self, identifier: str, archive_path: Path
    ) -> BrowseMediaSource:
        """Build a BrowseMediaSource listing all images inside an archive (natural order)."""
        images = self.manager.get_cached_archive_images(archive_path)
        children: list[BrowseMediaSource] = []

        for entry_name in images:
            mime_type = _guess_image_mime(entry_name)
            if not mime_type:
                continue
            child_id = f"{identifier}/{entry_name}"
            children.append(
                BrowseMediaSource(
                    domain=self.domain,
                    identifier=child_id,
                    media_class=MediaClass.IMAGE,
                    media_content_type=mime_type,
                    title=PurePosixPath(entry_name).name,
                    can_play=True,
                    can_expand=False,
                    thumbnail=self._thumbnail_url(child_id),
                )
            )

        cover_thumbnail = (
            self._thumbnail_url(f"{identifier}/{images[0]}") if images else None
        )

        return BrowseMediaSource(
            domain=self.domain,
            identifier=identifier,
            media_class=MediaClass.ALBUM,
            media_content_type=MediaType.IMAGE,
            title=archive_path.stem,
            can_play=False,
            can_expand=True,
            children_media_class=MediaClass.IMAGE,
            thumbnail=cover_thumbnail,
            children=children,
        )

    def _browse_directory(
        self,
        folder_id: str,
        identifier: str,
        dir_path: Path,
        title: str,
        cover_depth: int,
    ) -> BrowseMediaSource:
        """Build a BrowseMediaSource listing subdirectories, archives, and images."""
        dir_pairs: list[tuple[BrowseMediaSource, int]] = []
        archive_pairs: list[tuple[BrowseMediaSource, int]] = []
        image_pairs: list[tuple[BrowseMediaSource, int]] = []
        show_hidden = self.manager.settings.show_hidden_files
        sort_order = self.manager.settings.sort_order

        try:
            entries = list(dir_path.iterdir())
        except OSError as err:
            raise BrowseError(
                translation_domain=DOMAIN,
                translation_key="directory_read_error",
                translation_placeholders={"error": str(err)},
            ) from err

        for child in entries:
            if not show_hidden and child.name.startswith("."):
                continue
            if child.name == "__MACOSX":
                continue

            child_id = f"{identifier}/{child.name}"
            try:
                stat = child.stat()
                mtime_ns = stat.st_mtime_ns
                is_dir = child.is_dir()
                is_file = child.is_file()
            except OSError:
                continue

            if is_dir:
                child_depth = self.manager.get_effective_cover_depth(child, cover_depth)
                cover_id = self.manager.get_cached_folder_cover(
                    folder_id, child, child_id, child_depth
                )
                dir_pairs.append(
                    (
                        BrowseMediaSource(
                            domain=self.domain,
                            identifier=child_id,
                            media_class=MediaClass.DIRECTORY,
                            media_content_type="",
                            title=child.name,
                            can_play=False,
                            can_expand=True,
                            thumbnail=self._thumbnail_url(cover_id),
                        ),
                        mtime_ns,
                    )
                )
            elif is_file and _is_archive_path(child):
                images = self.manager.get_cached_archive_images(child)
                if not images:
                    continue
                archive_pairs.append(
                    (
                        BrowseMediaSource(
                            domain=self.domain,
                            identifier=child_id,
                            media_class=MediaClass.ALBUM,
                            media_content_type=MediaType.IMAGE,
                            title=child.stem,
                            can_play=False,
                            can_expand=True,
                            children_media_class=MediaClass.IMAGE,
                            thumbnail=self._thumbnail_url(f"{child_id}/{images[0]}"),
                        ),
                        mtime_ns,
                    )
                )
            elif is_file:
                mime_type = _guess_image_mime(child.name)
                if mime_type:
                    image_pairs.append(
                        (
                            BrowseMediaSource(
                                domain=self.domain,
                                identifier=child_id,
                                media_class=MediaClass.IMAGE,
                                media_content_type=mime_type,
                                title=child.name,
                                can_play=True,
                                can_expand=False,
                                thumbnail=self._thumbnail_url(child_id),
                            ),
                            mtime_ns,
                        )
                    )

        dir_children = _sort_entries(dir_pairs, sort_order)
        archive_children = _sort_entries(archive_pairs, sort_order)
        image_children = _sort_entries(image_pairs, sort_order)

        return BrowseMediaSource(
            domain=self.domain,
            identifier=identifier,
            media_class=MediaClass.DIRECTORY,
            media_content_type="",
            title=title,
            can_play=False,
            can_expand=True,
            children=dir_children + archive_children + image_children,
        )

    @override
    async def async_search_media(
        self, item: MediaSourceItem, query: SearchMediaQuery
    ) -> SearchMedia:
        """Search folders, archives, and images by case-insensitive substring."""
        if item.domain != self.domain:
            raise BrowseError(
                translation_domain=DOMAIN,
                translation_key="unknown_domain",
            )

        needle = query.search_query.strip().casefold()
        if not needle:
            return SearchMedia(result=[])

        filter_classes = (
            set(query.media_filter_classes) if query.media_filter_classes else None
        )

        results = await self.hass.async_add_executor_job(
            self._search_sync, item.identifier, needle, filter_classes
        )
        for node in results:
            if node.thumbnail and node.thumbnail.startswith("/"):
                node.thumbnail = self._sign_thumbnail(node.thumbnail)
        return SearchMedia(result=results)

    def _search_sync(
        self,
        identifier: str,
        needle: str,
        filter_classes: set[MediaClass] | None,
    ) -> list[BrowseMediaSource]:
        """Recursively search folders, archives, and image files synchronously."""
        results: list[BrowseMediaSource] = []
        show_hidden = self.manager.settings.show_hidden_files

        def _class_allowed(media_class: MediaClass) -> bool:
            return filter_classes is None or media_class in filter_classes

        def _walk_dir(
            folder_id: str,
            dir_path: Path,
            dir_identifier: str,
            cover_depth: int,
            remaining_depth: int,
        ) -> None:
            if remaining_depth < 0 or len(results) >= SEARCH_MAX_RESULTS:
                return
            try:
                entries = list(dir_path.iterdir())
            except OSError:
                return

            entries.sort(key=lambda p: _natural_sort_key(p.name))
            for child in entries:
                if len(results) >= SEARCH_MAX_RESULTS:
                    return
                if not show_hidden and child.name.startswith("."):
                    continue
                if child.name == "__MACOSX":
                    continue
                child_id = f"{dir_identifier}/{child.name}"
                try:
                    is_dir = child.is_dir()
                    is_file = child.is_file()
                except OSError:
                    continue

                if is_dir:
                    if needle in child.name.casefold() and _class_allowed(
                        MediaClass.DIRECTORY
                    ):
                        eff_depth = self.manager.get_effective_cover_depth(
                            child, cover_depth
                        )
                        cover_id = self.manager.get_cached_folder_cover(
                            folder_id, child, child_id, eff_depth
                        )
                        results.append(
                            BrowseMediaSource(
                                domain=self.domain,
                                identifier=child_id,
                                media_class=MediaClass.DIRECTORY,
                                media_content_type="",
                                title=child.name,
                                can_play=False,
                                can_expand=True,
                                thumbnail=self._thumbnail_url(cover_id),
                            )
                        )
                    if remaining_depth > 0:
                        _walk_dir(
                            folder_id,
                            child,
                            child_id,
                            cover_depth,
                            remaining_depth - 1,
                        )
                elif is_file and _is_archive_path(child):
                    if needle in child.stem.casefold() and _class_allowed(
                        MediaClass.ALBUM
                    ):
                        images = self.manager.get_cached_archive_images(child)
                        cover_id = f"{child_id}/{images[0]}" if images else None
                        results.append(
                            BrowseMediaSource(
                                domain=self.domain,
                                identifier=child_id,
                                media_class=MediaClass.ALBUM,
                                media_content_type=MediaType.IMAGE,
                                title=child.stem,
                                can_play=False,
                                can_expand=True,
                                children_media_class=MediaClass.IMAGE,
                                thumbnail=self._thumbnail_url(cover_id),
                            )
                        )
                elif is_file:
                    mime_type = _guess_image_mime(child.name)
                    if (
                        mime_type
                        and needle in child.name.casefold()
                        and _class_allowed(MediaClass.IMAGE)
                    ):
                        results.append(
                            BrowseMediaSource(
                                domain=self.domain,
                                identifier=child_id,
                                media_class=MediaClass.IMAGE,
                                media_content_type=mime_type,
                                title=child.name,
                                can_play=True,
                                can_expand=False,
                                thumbnail=self._thumbnail_url(child_id),
                            )
                        )

        if not identifier:
            for folder_id, folder_cfg in self._visible_root_folders():
                if len(results) >= SEARCH_MAX_RESULTS:
                    break
                try:
                    if not folder_cfg.path.exists() or not folder_cfg.path.is_dir():
                        continue
                except OSError:
                    continue
                _walk_dir(
                    folder_id,
                    folder_cfg.path,
                    folder_id,
                    folder_cfg.cover_depth,
                    SEARCH_MAX_DEPTH,
                )
            return results

        try:
            folder_id, folder_cfg, _ = self._parse_folder_and_parts(identifier)
            fs_path, entry_name = self.resolve_identifier(identifier)
        except Unresolvable:
            return []

        if entry_name is not None:
            return []

        if fs_path.is_file() and _is_archive_path(fs_path):
            if not _class_allowed(MediaClass.IMAGE):
                return []
            for img_entry in self.manager.get_cached_archive_images(fs_path):
                if len(results) >= SEARCH_MAX_RESULTS:
                    break
                img_name = PurePosixPath(img_entry).name
                if needle in img_name.casefold():
                    mime_type = _guess_image_mime(img_entry)
                    if not mime_type:
                        continue
                    child_id = f"{identifier}/{img_entry}"
                    results.append(
                        BrowseMediaSource(
                            domain=self.domain,
                            identifier=child_id,
                            media_class=MediaClass.IMAGE,
                            media_content_type=mime_type,
                            title=img_name,
                            can_play=True,
                            can_expand=False,
                            thumbnail=self._thumbnail_url(child_id),
                        )
                    )
            return results

        if fs_path.is_dir():
            _walk_dir(
                folder_id, fs_path, identifier, folder_cfg.cover_depth, SEARCH_MAX_DEPTH
            )

        return results


class ZipImageViewerView(HomeAssistantView):
    """HTTP view to serve full-resolution original images from disk or archives."""

    url = f"{API_ITEM_URL_PREFIX}/{{path:.*}}"
    name = f"api:{DOMAIN}:item"
    requires_auth = True

    def __init__(self, hass: HomeAssistant, manager: ZipImageViewerManager) -> None:
        """Initialize the HTTP view."""
        self.hass = hass
        self.manager = manager

    async def get(self, request: web.Request, path: str) -> web.StreamResponse:
        """Serve an original image directly from disk or inside an archive."""
        try:
            fs_path, entry_name = await self.hass.async_add_executor_job(
                self.manager.source.resolve_identifier, path
            )
        except Unresolvable as err:
            raise web.HTTPNotFound from err

        if entry_name is not None:
            mime_type = _guess_image_mime(entry_name)
            if not mime_type:
                raise web.HTTPNotFound

            try:
                stat = await self.hass.async_add_executor_job(fs_path.stat)
            except OSError as err:
                raise web.HTTPNotFound from err

            etag = _make_etag("item", stat.st_mtime_ns, stat.st_size, entry_name)
            headers = {
                hdrs.CACHE_CONTROL: "private, max-age=3600",
                hdrs.ETAG: etag,
            }
            if _etag_matches(request.headers.get(hdrs.IF_NONE_MATCH), etag):
                return web.Response(status=304, headers=headers)

            try:
                data = await self.hass.async_add_executor_job(
                    _read_archive_entry_sync, fs_path, entry_name
                )
            except rarfile.RarCannotExec as err:
                self.manager._report_rar_tool_missing()  # noqa: SLF001
                LOGGER.warning("No RAR extraction tool available: %s", err)
                raise web.HTTPNotFound from err
            except (
                KeyError,
                zipfile.BadZipFile,
                rarfile.Error,
                tarfile.TarError,
                OSError,
                RuntimeError,
            ) as err:
                LOGGER.debug("Failed reading %s from %s: %s", entry_name, fs_path, err)
                raise web.HTTPNotFound from err

            return web.Response(
                body=data,
                content_type=mime_type,
                headers=headers,
            )

        if not await self.hass.async_add_executor_job(fs_path.is_file):
            raise web.HTTPNotFound

        mime_type = _guess_image_mime(fs_path.name)
        if not mime_type:
            raise web.HTTPNotFound

        return web.FileResponse(
            fs_path,
            headers={
                hdrs.CONTENT_TYPE: mime_type,
                hdrs.CACHE_CONTROL: "private, max-age=3600",
            },
        )


class ZipImageViewerThumbView(HomeAssistantView):
    """HTTP view to serve cached WebP thumbnails for fast Media Browser scrolling."""

    url = f"{API_THUMB_URL_PREFIX}/{{path:.*}}"
    name = f"api:{DOMAIN}:thumb"
    requires_auth = True

    def __init__(self, hass: HomeAssistant, manager: ZipImageViewerManager) -> None:
        """Initialize the thumbnail view."""
        self.hass = hass
        self.manager = manager

    async def get(self, request: web.Request, path: str) -> web.StreamResponse:
        """Serve a WebP thumbnail (with raw image fallback and ETag/304 support)."""
        try:
            fs_path, entry_name = await self.hass.async_add_executor_job(
                self.manager.source.resolve_identifier, path
            )
        except Unresolvable as err:
            raise web.HTTPNotFound from err

        target_name = entry_name if entry_name is not None else fs_path.name
        mime_type = _guess_image_mime(target_name)
        if not mime_type:
            raise web.HTTPNotFound

        if entry_name is None and not await self.hass.async_add_executor_job(
            fs_path.is_file
        ):
            raise web.HTTPNotFound

        try:
            body, out_mime, etag = await self.hass.async_add_executor_job(
                self.manager.get_thumbnail_sync,
                path,
                fs_path,
                entry_name,
                mime_type,
            )
        except rarfile.RarCannotExec as err:
            self.manager._report_rar_tool_missing()  # noqa: SLF001
            LOGGER.warning("No RAR extraction tool available: %s", err)
            raise web.HTTPNotFound from err
        except (
            KeyError,
            zipfile.BadZipFile,
            rarfile.Error,
            tarfile.TarError,
            OSError,
            RuntimeError,
        ) as err:
            LOGGER.debug("Failed generating thumbnail for %s: %s", path, err)
            raise web.HTTPNotFound from err

        headers = {
            hdrs.CACHE_CONTROL: "private, max-age=3600",
            hdrs.ETAG: etag,
        }
        if _etag_matches(request.headers.get(hdrs.IF_NONE_MATCH), etag):
            return web.Response(status=304, headers=headers)

        return web.Response(
            body=body,
            content_type=out_mime,
            headers=headers,
        )
