"""Diagnostics support for Zip Image Viewer."""

from __future__ import annotations

import re
from typing import Any

from homeassistant.core import HomeAssistant

from . import ZipImageViewerConfigEntry
from .const import FRONTEND_VERSION
from .media_source import HAS_PILLOW

_HOME_PATH_RE = re.compile(r"(/(?:Users|home)/)[^/]+")


def _redact_value(value: Any) -> Any:
    """Recursively redact OS usernames inside filesystem paths."""
    if isinstance(value, str):
        return _HOME_PATH_RE.sub(r"\1**REDACTED**", value)
    if isinstance(value, dict):
        return {k: _redact_value(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_redact_value(item) for item in value]
    return value


async def async_get_config_entry_diagnostics(
    hass: HomeAssistant, entry: ZipImageViewerConfigEntry
) -> dict[str, Any]:
    """Return diagnostics for an Zip Image Viewer config entry."""
    manager = entry.runtime_data
    folders_diag = [
        {
            "folder_id": fid,
            "label": cfg.display_label(fid),
            "path": _redact_value(str(cfg.path)),
            "cover_depth": cfg.cover_depth,
            "show_in_root": cfg.show_in_root,
            "accessible": manager.folder_status.get(fid, False),
        }
        for fid, cfg in manager.settings.folders.items()
    ]

    return {
        "frontend_version": FRONTEND_VERSION,
        "config_entry": {
            "entry_id": entry.entry_id,
            "title": entry.title,
            "version": entry.version,
            "minor_version": entry.minor_version,
            "source": entry.source,
            "data": _redact_value(dict(entry.data)),
            "options": _redact_value(dict(entry.options)),
        },
        "folders": folders_diag,
        "capabilities": {
            "pillow_available": HAS_PILLOW,
            "rar_backend": manager.rar_backend,
            "rar_tools": _redact_value(manager.rar_tools),
        },
        "cache_stats": {
            "archive_cache_entries": manager.archive_cache_count,
            "archive_cache_limit": manager.settings.archive_cache_size,
            "cover_cache_entries": manager.cover_cache_count,
            "thumbnail_cache_entries": manager.thumb_cache_count,
            "thumbnails_enabled": manager.settings.enable_thumbnails,
            "thumbnail_size_px": manager.settings.thumbnail_size,
        },
    }
