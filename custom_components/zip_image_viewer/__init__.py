"""Zip Image Viewer integration for browsing images inside CBZ/ZIP/CBR/RAR/CBT/TAR archives."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import SOURCE_IMPORT, ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

from .const import (
    CONF_COVER_DEPTH,
    CONF_FOLDERS,
    CONF_NAME,
    CONF_PATH,
    CONF_ROOT_DIR,
    CONF_SHOW_IN_ROOT,
    DEFAULT_COVER_DEPTH,
    DEFAULT_NAME,
    DEFAULT_SHOW_IN_ROOT,
    DOMAIN,
    FRONTEND_JS_URL,
    FRONTEND_STATIC_URL,
    FRONTEND_VERSION,
    PLATFORMS,
    SERVICE_CLEAR_CACHE,
    SERVICE_RESCAN_FOLDERS,
    WS_TYPE_GET_CONFIG,
)
from .media_source import (
    ZipImageViewerManager,
    ZipImageViewerThumbView,
    ZipImageViewerView,
    build_runtime_settings,
)

type ZipImageViewerConfigEntry = ConfigEntry[ZipImageViewerManager]

_GLOBAL_READY_KEY = f"{DOMAIN}_global_ready"

FOLDER_ITEM_SCHEMA = vol.Any(
    cv.string,
    vol.Schema(
        {
            vol.Required(CONF_PATH): cv.string,
            vol.Optional(CONF_COVER_DEPTH, default=DEFAULT_COVER_DEPTH): vol.All(
                vol.Coerce(int), vol.Range(min=0, max=5)
            ),
            vol.Optional(
                CONF_SHOW_IN_ROOT, default=DEFAULT_SHOW_IN_ROOT
            ): cv.boolean,
        }
    ),
)

CONFIG_SCHEMA = vol.Schema(
    {
        DOMAIN: vol.Schema(
            {
                vol.Optional(CONF_ROOT_DIR): cv.string,
                vol.Optional(CONF_FOLDERS): {cv.string: FOLDER_ITEM_SCHEMA},
                vol.Optional(CONF_NAME, default=DEFAULT_NAME): cv.string,
            }
        )
    },
    extra=vol.ALLOW_EXTRA,
)


@callback
@websocket_api.websocket_command({vol.Required("type"): WS_TYPE_GET_CONFIG})
def ws_get_config(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return frontend lightbox configuration defaults."""
    manager: ZipImageViewerManager | None = hass.data.get(DOMAIN)
    payload = manager.get_ws_config() if manager is not None else {}
    connection.send_result(msg["id"], payload)


async def _async_ensure_global_setup(hass: HomeAssistant) -> ZipImageViewerManager:
    """Idempotently set up singleton manager, HTTP views, JS module, WS, and services."""
    manager: ZipImageViewerManager | None = hass.data.get(DOMAIN)
    if manager is None:
        manager = ZipImageViewerManager(hass, build_runtime_settings())
        hass.data[DOMAIN] = manager

    if hass.data.get(_GLOBAL_READY_KEY):
        return manager

    hass.http.register_view(ZipImageViewerView(hass, manager))
    hass.http.register_view(ZipImageViewerThumbView(hass, manager))

    frontend_dir = Path(__file__).parent / "frontend"
    js_path = frontend_dir / "media-lightbox.js"
    if await hass.async_add_executor_job(js_path.is_file):
        await hass.http.async_register_static_paths(
            [StaticPathConfig(FRONTEND_STATIC_URL, str(frontend_dir), cache_headers=False)]
        )
        add_extra_js_url(hass, f"{FRONTEND_JS_URL}?v={FRONTEND_VERSION}")

    websocket_api.async_register_command(hass, ws_get_config)

    async def _handle_clear_cache(_call: ServiceCall) -> None:
        mgr: ZipImageViewerManager | None = hass.data.get(DOMAIN)
        if mgr is not None:
            await mgr.async_clear_caches()

    async def _handle_rescan_folders(_call: ServiceCall) -> None:
        mgr: ZipImageViewerManager | None = hass.data.get(DOMAIN)
        if mgr is not None:
            await mgr.async_rescan_folders()

    if not hass.services.has_service(DOMAIN, SERVICE_CLEAR_CACHE):
        hass.services.async_register(DOMAIN, SERVICE_CLEAR_CACHE, _handle_clear_cache)
    if not hass.services.has_service(DOMAIN, SERVICE_RESCAN_FOLDERS):
        hass.services.async_register(
            DOMAIN, SERVICE_RESCAN_FOLDERS, _handle_rescan_folders
        )

    hass.data[_GLOBAL_READY_KEY] = True
    return manager


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Set up Zip Image Viewer and trigger one-time YAML import if needed."""
    manager = await _async_ensure_global_setup(hass)

    yaml_conf: dict[str, Any] | None = config.get(DOMAIN)
    if yaml_conf is not None and not hass.config_entries.async_entries(DOMAIN):
        manager.apply_settings(build_runtime_settings(data=yaml_conf))
        hass.async_create_task(
            hass.config_entries.flow.async_init(
                DOMAIN,
                context={"source": SOURCE_IMPORT},
                data=dict(yaml_conf),
            )
        )

    return True


async def async_setup_entry(
    hass: HomeAssistant, entry: ZipImageViewerConfigEntry
) -> bool:
    """Set up Zip Image Viewer from a config entry."""
    manager = await _async_ensure_global_setup(hass)
    settings = build_runtime_settings(data=entry.data, options=entry.options)
    manager.apply_settings(settings, entry_id=entry.entry_id)
    entry.runtime_data = manager

    await manager.async_check_repairs()
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(
    hass: HomeAssistant, entry: ZipImageViewerConfigEntry
) -> bool:
    """Unload an Zip Image Viewer config entry."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unload_ok:
        manager: ZipImageViewerManager | None = hass.data.get(DOMAIN)
        if manager is not None:
            manager.clear_all_issues()
            if manager.entry_id == entry.entry_id:
                manager.entry_id = None
    return unload_ok
