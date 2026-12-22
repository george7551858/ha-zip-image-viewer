"""Diagnostic sensors for Zip Image Viewer."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from homeassistant.components.sensor import SensorEntity, SensorStateClass
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import ZipImageViewerConfigEntry
from .const import DOMAIN, FRONTEND_VERSION
from .media_source import HAS_PILLOW, ZipImageViewerManager


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ZipImageViewerConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up Zip Image Viewer diagnostic sensors."""
    manager = entry.runtime_data
    async_add_entities(
        [
            ZipImageViewerFoldersSensor(entry, manager),
            ZipImageViewerCachedArchivesSensor(entry, manager),
            ZipImageViewerCachedThumbnailsSensor(entry, manager),
        ]
    )


class _ZipImageViewerBaseSensor(SensorEntity):
    """Base diagnostic sensor tied to the Zip Image Viewer service device."""

    _attr_has_entity_name = True
    _attr_should_poll = False
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(
        self,
        entry: ZipImageViewerConfigEntry,
        manager: ZipImageViewerManager,
        key: str,
    ) -> None:
        """Initialize the base sensor."""
        self._manager = manager
        self._attr_translation_key = key
        self._attr_unique_id = f"{entry.entry_id}_{key}"
        self._attr_device_info = DeviceInfo(
            entry_type=DeviceEntryType.SERVICE,
            identifiers={(DOMAIN, entry.entry_id)},
            name=entry.title,
            manufacturer="Zip Image Viewer",
            sw_version=FRONTEND_VERSION,
        )
        self._unsub: Callable[[], None] | None = None

    async def async_added_to_hass(self) -> None:
        """Subscribe to manager updates."""
        self._unsub = self._manager.add_listener(self._handle_update)
        self.async_on_remove(self._unsub)

    @callback
    def _handle_update(self) -> None:
        """Write updated sensor state when manager notifies listeners."""
        self.async_write_ha_state()


class ZipImageViewerFoldersSensor(_ZipImageViewerBaseSensor):
    """Sensor reporting accessible configured media folders."""

    def __init__(
        self, entry: ZipImageViewerConfigEntry, manager: ZipImageViewerManager
    ) -> None:
        """Initialize configured folders sensor."""
        super().__init__(entry, manager, "configured_folders")

    @property
    def native_value(self) -> int:
        """Return number of accessible folders."""
        return self._manager.accessible_folder_count

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return folder accessibility breakdown."""
        accessible = sorted(
            fid for fid, ok in self._manager.folder_status.items() if ok
        )
        missing = sorted(
            fid for fid, ok in self._manager.folder_status.items() if not ok
        )
        return {
            "total_configured": len(self._manager.settings.folders),
            "accessible_folders": accessible,
            "missing_folders": missing,
            "rar_backend": self._manager.rar_backend,
            "pillow_available": HAS_PILLOW,
        }


class ZipImageViewerCachedArchivesSensor(_ZipImageViewerBaseSensor):
    """Sensor reporting cached archive index entries."""

    def __init__(
        self, entry: ZipImageViewerConfigEntry, manager: ZipImageViewerManager
    ) -> None:
        """Initialize cached archives sensor."""
        super().__init__(entry, manager, "cached_archives")

    @property
    def native_value(self) -> int:
        """Return number of cached archives."""
        return self._manager.archive_cache_count

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return cache statistics."""
        return {
            "cover_cache_entries": self._manager.cover_cache_count,
            "archive_cache_limit": self._manager.settings.archive_cache_size,
        }


class ZipImageViewerCachedThumbnailsSensor(_ZipImageViewerBaseSensor):
    """Sensor reporting cached WebP thumbnails."""

    def __init__(
        self, entry: ZipImageViewerConfigEntry, manager: ZipImageViewerManager
    ) -> None:
        """Initialize cached thumbnails sensor."""
        super().__init__(entry, manager, "cached_thumbnails")

    @property
    def native_value(self) -> int:
        """Return number of cached thumbnails."""
        return self._manager.thumb_cache_count

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return thumbnail settings."""
        return {
            "thumbnails_enabled": self._manager.settings.enable_thumbnails,
            "thumbnail_size_px": self._manager.settings.thumbnail_size,
            "pillow_available": HAS_PILLOW,
        }
