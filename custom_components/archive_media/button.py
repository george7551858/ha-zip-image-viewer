"""Action button entities for Archive Media."""

from __future__ import annotations

from homeassistant.components.button import ButtonEntity
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import ArchiveMediaConfigEntry
from .const import DOMAIN, FRONTEND_VERSION
from .media_source import ArchiveMediaManager


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ArchiveMediaConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up Archive Media action buttons."""
    manager = entry.runtime_data
    async_add_entities(
        [
            ArchiveMediaClearCacheButton(entry, manager),
            ArchiveMediaRescanFoldersButton(entry, manager),
        ]
    )


class _ArchiveMediaBaseButton(ButtonEntity):
    """Base action button tied to the Archive Media service device."""

    _attr_has_entity_name = True
    _attr_entity_category = EntityCategory.CONFIG

    def __init__(
        self,
        entry: ArchiveMediaConfigEntry,
        manager: ArchiveMediaManager,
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


class ArchiveMediaClearCacheButton(_ArchiveMediaBaseButton):
    """Button to clear Archive Media archive, cover, and thumbnail caches."""

    def __init__(
        self, entry: ArchiveMediaConfigEntry, manager: ArchiveMediaManager
    ) -> None:
        """Initialize clear cache button."""
        super().__init__(entry, manager, "clear_cache")

    async def async_press(self) -> None:
        """Clear all caches."""
        await self._manager.async_clear_caches()


class ArchiveMediaRescanFoldersButton(_ArchiveMediaBaseButton):
    """Button to clear caches and rescan configured folders and repairs."""

    def __init__(
        self, entry: ArchiveMediaConfigEntry, manager: ArchiveMediaManager
    ) -> None:
        """Initialize rescan folders button."""
        super().__init__(entry, manager, "rescan_folders")

    async def async_press(self) -> None:
        """Rescan folders and refresh repair issues."""
        await self._manager.async_rescan_folders()
