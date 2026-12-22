"""Action button entities for Zip Image Viewer."""

from __future__ import annotations

from homeassistant.components.button import ButtonEntity
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import ZipImageViewerConfigEntry
from .const import DOMAIN, FRONTEND_VERSION
from .media_source import ZipImageViewerManager


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ZipImageViewerConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up Zip Image Viewer action buttons."""
    manager = entry.runtime_data
    async_add_entities(
        [
            ZipImageViewerClearCacheButton(entry, manager),
            ZipImageViewerRescanFoldersButton(entry, manager),
        ]
    )


class _ZipImageViewerBaseButton(ButtonEntity):
    """Base action button tied to the Zip Image Viewer service device."""

    _attr_has_entity_name = True
    _attr_entity_category = EntityCategory.CONFIG

    def __init__(
        self,
        entry: ZipImageViewerConfigEntry,
        manager: ZipImageViewerManager,
        key: str,
    ) -> None:
        """Initialize base button."""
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


class ZipImageViewerClearCacheButton(_ZipImageViewerBaseButton):
    """Button to clear Zip Image Viewer archive, cover, and thumbnail caches."""

    def __init__(
        self, entry: ZipImageViewerConfigEntry, manager: ZipImageViewerManager
    ) -> None:
        """Initialize clear cache button."""
        super().__init__(entry, manager, "clear_cache")

    async def async_press(self) -> None:
        """Clear all caches."""
        await self._manager.async_clear_caches()


class ZipImageViewerRescanFoldersButton(_ZipImageViewerBaseButton):
    """Button to clear caches and rescan configured folders and repairs."""

    def __init__(
        self, entry: ZipImageViewerConfigEntry, manager: ZipImageViewerManager
    ) -> None:
        """Initialize rescan folders button."""
        super().__init__(entry, manager, "rescan_folders")

    async def async_press(self) -> None:
        """Rescan folders and refresh repair issues."""
        await self._manager.async_rescan_folders()
