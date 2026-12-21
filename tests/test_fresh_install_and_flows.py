"""End-to-end tests for fresh installation, config flow, options flow, services, entities, and diagnostics."""

from __future__ import annotations

from pathlib import Path
from typing import Any
from unittest.mock import MagicMock

import pytest

import custom_components.archive_media as am_init
from custom_components.archive_media import (
    button as am_button,
    config_flow as am_cf,
    const as am_const,
    diagnostics as am_diag,
    sensor as am_sensor,
)


def _make_config_entry(
    entry_id: str,
    title: str,
    data: dict[str, Any],
    options: dict[str, Any],
    source: str = "user",
) -> MagicMock:
    entry = MagicMock()
    entry.domain = am_const.DOMAIN
    entry.entry_id = entry_id
    entry.title = title
    entry.version = 1
    entry.minor_version = 1
    entry.source = source
    entry.data = data
    entry.options = options
    entry.runtime_data = None
    return entry


async def test_fresh_install_full_lifecycle(
    fake_hass: MagicMock, sample_media_tree: dict[str, Path], tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Simulate a brand-new user installing Archive Media with zero YAML config."""
    monkeypatch.setattr(am_init, "add_extra_js_url", MagicMock())
    monkeypatch.setattr(am_init.websocket_api, "async_register_command", MagicMock())

    # 1. HA starts with empty config (no archive_media in configuration.yaml)
    assert await am_init.async_setup(fake_hass, {}) is True
    fake_hass.config_entries.flow.async_init.assert_not_called()

    # 2. User opens Add Integration -> Archive Media
    flow = am_cf.ArchiveMediaConfigFlow()
    flow.hass = fake_hass
    flow.context = {"source": "user"}
    monkeypatch.setattr(flow, "async_set_unique_id", AsyncMock_noop())
    monkeypatch.setattr(flow, "_abort_if_unique_id_configured", lambda: None)

    step_form = await flow.async_step_user(None)
    assert step_form["type"] == "form"
    assert step_form["step_id"] == "user"

    # 3. Validation catches relative path, missing path, and invalid folder_id
    err_rel = await flow.async_step_user(
        {
            am_const.CONF_NAME: "My Comics",
            am_const.CONF_FOLDER_ID: "bad/id",
            am_const.CONF_PATH: "relative/folder",
            am_const.CONF_COVER_DEPTH: 2,
            am_const.CONF_SHOW_IN_ROOT: True,
        }
    )
    assert err_rel["type"] == "form"
    assert err_rel["errors"] == {
        am_const.CONF_PATH: "not_absolute_path",
        am_const.CONF_FOLDER_ID: "invalid_folder_id",
    }

    err_missing = await flow.async_step_user(
        {
            am_const.CONF_NAME: "My Comics",
            am_const.CONF_FOLDER_ID: "",
            am_const.CONF_PATH: str(tmp_path / "does_not_exist"),
            am_const.CONF_COVER_DEPTH: 1,
            am_const.CONF_SHOW_IN_ROOT: True,
        }
    )
    assert err_missing["errors"] == {am_const.CONF_PATH: "path_not_found"}

    # 4. Valid fresh setup (blank folder_id auto-derives "library" from path)
    # Simulate RAR tool installed on host -> immediate entry creation
    monkeypatch.setattr(am_cf, "detect_rar_tools", lambda: {"unar": "/opt/homebrew/bin/unar"})
    created = await flow.async_step_user(
        {
            am_const.CONF_NAME: "My Comics",
            am_const.CONF_FOLDER_ID: "",
            am_const.CONF_PATH: str(sample_media_tree["root"]),
            am_const.CONF_COVER_DEPTH: 2.0,
            am_const.CONF_SHOW_IN_ROOT: True,
        }
    )
    assert created["type"] == "create_entry"
    assert created["title"] == "My Comics"
    assert "library" in created["data"][am_const.CONF_FOLDERS]

    # 5. HA sets up the newly created ConfigEntry
    entry = _make_config_entry(
        "fresh_entry_01",
        created["title"],
        created["data"],
        created["options"],
    )
    fake_hass.config_entries._store[entry.entry_id] = entry

    assert await am_init.async_setup_entry(fake_hass, entry) is True
    assert entry.runtime_data is not None
    manager = entry.runtime_data
    assert manager.accessible_folder_count == 1
    assert manager.source.name == "My Comics"

    # 6. Set up sensor & button entities and verify live callback updates
    added_sensors: list[Any] = []
    await am_sensor.async_setup_entry(fake_hass, entry, added_sensors.extend)
    assert len(added_sensors) == 3

    for s in added_sensors:
        s.hass = fake_hass
        s.async_write_ha_state = MagicMock()
        await s.async_added_to_hass()

    folders_sensor, archives_sensor, thumbs_sensor = added_sensors
    assert folders_sensor.native_value == 1
    assert folders_sensor.extra_state_attributes["accessible_folders"] == ["library"]
    assert archives_sensor.native_value == 0
    assert archives_sensor.extra_state_attributes["archive_cache_limit"] == 512
    assert thumbs_sensor.native_value == 0
    assert thumbs_sensor.extra_state_attributes["thumbnails_enabled"] is True

    # Populate archive cache and trigger clear_cache button
    manager.get_cached_archive_images(sample_media_tree["cbz"])
    assert archives_sensor.native_value == 1

    added_buttons: list[Any] = []
    await am_button.async_setup_entry(fake_hass, entry, added_buttons.extend)
    assert len(added_buttons) == 2
    clear_btn, rescan_btn = added_buttons

    await clear_btn.async_press()
    assert archives_sensor.native_value == 0
    folders_sensor.async_write_ha_state.assert_called()

    await rescan_btn.async_press()
    assert folders_sensor.native_value == 1

    # 7. Test registered HA services & WebSocket config command
    manager.get_cached_archive_images(sample_media_tree["cbz"])
    assert manager.archive_cache_count == 1
    await fake_hass.services.registered[(am_const.DOMAIN, am_const.SERVICE_CLEAR_CACHE)](
        MagicMock()
    )
    assert manager.archive_cache_count == 0

    await fake_hass.services.registered[
        (am_const.DOMAIN, am_const.SERVICE_RESCAN_FOLDERS)
    ](MagicMock())
    assert manager.accessible_folder_count == 1

    ws_conn = MagicMock()
    am_init.ws_get_config(fake_hass, ws_conn, {"id": 42, "type": am_const.WS_TYPE_GET_CONFIG})
    ws_conn.send_result.assert_called_once_with(
        42,
        {
            am_const.CONF_LIGHTBOX_SCOPE: "archive_media",
            am_const.CONF_READING_DIRECTION: "ltr",
            am_const.CONF_FIT_MODE: "contain",
            am_const.CONF_PRELOAD_PAGES: 2,
            am_const.CONF_NAME: "My Comics",
        },
    )

    # 8. Diagnostics redaction check
    entry.data = {
        am_const.CONF_FOLDERS: {
            "home_test": {"path": "/Users/secretuser/Comics"},
            "linux_test": {"path": "/home/bob/Manga"},
        },
        "extra_list": ["/Users/secretuser/a", 123],
    }
    diag = await am_diag.async_get_config_entry_diagnostics(fake_hass, entry)
    assert diag["config_entry"]["data"][am_const.CONF_FOLDERS]["home_test"]["path"] == "/Users/**REDACTED**/Comics"
    assert diag["config_entry"]["data"][am_const.CONF_FOLDERS]["linux_test"]["path"] == "/home/**REDACTED**/Manga"

    # 9. Clean unload
    assert await am_init.async_unload_entry(fake_hass, entry) is True
    assert manager.entry_id is None


async def test_fresh_install_missing_rar_tool_warning_and_recheck(
    fake_hass: MagicMock, sample_media_tree: dict[str, Path], monkeypatch: pytest.MonkeyPatch
) -> None:
    """When no RAR extractor is installed, setup warns user with recheck & continue options."""
    flow = am_cf.ArchiveMediaConfigFlow()
    flow.hass = fake_hass
    flow.context = {"source": "user"}
    monkeypatch.setattr(flow, "async_set_unique_id", AsyncMock_noop())
    monkeypatch.setattr(flow, "_abort_if_unique_id_configured", lambda: None)
    monkeypatch.setattr(am_cf, "detect_rar_tools", lambda: {"unrar": None, "unar": None, "7z": None, "7zz": None})

    # Submit valid folder -> redirected to missing_rar_tool warning menu
    res = await flow.async_step_user(
        {
            am_const.CONF_NAME: "Fresh Lib",
            am_const.CONF_FOLDER_ID: "comics",
            am_const.CONF_PATH: str(sample_media_tree["root"]),
            am_const.CONF_COVER_DEPTH: 1,
            am_const.CONF_SHOW_IN_ROOT: True,
        }
    )
    assert res["type"] == "menu"
    assert res["step_id"] == "missing_rar_tool"
    assert res["menu_options"] == ["recheck_rar_tool", "continue_without_rar"]

    # Re-check while still missing -> stays on warning menu
    still_missing = await flow.async_step_recheck_rar_tool()
    assert still_missing["type"] == "menu"
    assert still_missing["step_id"] == "missing_rar_tool"

    # Continue without RAR -> creates entry cleanly
    created_no_rar = await flow.async_step_continue_without_rar()
    assert created_no_rar["type"] == "create_entry"
    assert created_no_rar["title"] == "Fresh Lib"

    # Now test re-check succeeding after user installs unar
    res2 = await flow.async_step_user(
        {
            am_const.CONF_NAME: "Fresh Lib 2",
            am_const.CONF_FOLDER_ID: "comics",
            am_const.CONF_PATH: str(sample_media_tree["root"]),
            am_const.CONF_COVER_DEPTH: 1,
            am_const.CONF_SHOW_IN_ROOT: True,
        }
    )
    assert res2["step_id"] == "missing_rar_tool"

    monkeypatch.setattr(am_cf, "detect_rar_tools", lambda: {"unar": "/usr/bin/unar"})
    created_after_install = await flow.async_step_recheck_rar_tool()
    assert created_after_install["type"] == "create_entry"
    assert created_after_install["title"] == "Fresh Lib 2"


async def test_yaml_import_and_options_and_reconfigure_flows(
    fake_hass: MagicMock, sample_media_tree: dict[str, Path], tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Test legacy YAML auto-import, Reconfigure flow, and all 5 OptionsFlow menu branches."""
    monkeypatch.setattr(am_init, "add_extra_js_url", MagicMock())
    monkeypatch.setattr(am_init.websocket_api, "async_register_command", MagicMock())

    yaml_cfg = {
        am_const.DOMAIN: {
            am_const.CONF_NAME: "YAML Archive",
            am_const.CONF_FOLDERS: {
                "main": str(sample_media_tree["root"]),
                "sub_rule": {
                    am_const.CONF_PATH: str(sample_media_tree["series_b"]),
                    am_const.CONF_COVER_DEPTH: 2,
                    am_const.CONF_SHOW_IN_ROOT: False,
                },
            },
        }
    }
    validated = am_init.CONFIG_SCHEMA(yaml_cfg)
    assert await am_init.async_setup(fake_hass, validated) is True
    await fake_hass.loop.create_task(_yield_once())
    fake_hass.config_entries.flow.async_init.assert_called_once()

    # Run import step
    flow = am_cf.ArchiveMediaConfigFlow()
    flow.hass = fake_hass
    monkeypatch.setattr(flow, "async_set_unique_id", AsyncMock_noop())
    monkeypatch.setattr(flow, "_abort_if_unique_id_configured", lambda: None)

    imp = await flow.async_step_import(validated[am_const.DOMAIN])
    assert imp["type"] == "create_entry"
    assert set(imp["data"][am_const.CONF_FOLDERS]) == {"main", "sub_rule"}

    entry = _make_config_entry(
        "imp_entry", imp["title"], imp["data"], imp["options"], source="import"
    )
    fake_hass.config_entries._store[entry.entry_id] = entry

    # Subsequent async_setup when entry already exists must NOT trigger import again
    fake_hass.config_entries.flow.async_init.reset_mock()
    assert await am_init.async_setup(fake_hass, validated) is True
    fake_hass.config_entries.flow.async_init.assert_not_called()

    # Reconfigure flow (form + submit)
    monkeypatch.setattr(flow, "_get_reconfigure_entry", lambda: entry)
    reconf_form = await flow.async_step_reconfigure(None)
    assert reconf_form["type"] == "form"

    monkeypatch.setattr(
        flow,
        "async_update_reload_and_abort",
        lambda ent, **kw: {"type": "abort", "reason": kw["reason"], "kw": kw},
    )
    reconf_done = await flow.async_step_reconfigure(
        {
            am_const.CONF_NAME: "Renamed Media",
            am_const.CONF_SORT_ORDER: am_const.SORT_MTIME_DESC,
            am_const.CONF_READING_DIRECTION: am_const.READING_RTL,
        }
    )
    assert reconf_done["reason"] == "reconfigure_successful"
    assert reconf_done["kw"]["title"] == "Renamed Media"

    # OptionsFlow: test all 5 menu actions & error branches
    opt = am_cf.ArchiveMediaConfigFlow.async_get_options_flow(entry)
    opt.hass = fake_hass
    opt.handler = entry.entry_id

    menu = await opt.async_step_init()
    assert menu["type"] == "menu"
    assert len(menu["menu_options"]) == 5

    # 1) add_folder: duplicate ID error, invalid path error, then valid add
    extra_dir = tmp_path / "extra_photos"
    extra_dir.mkdir()
    assert (await opt.async_step_add_folder(None))["type"] == "form"

    dup_err = await opt.async_step_add_folder(
        {
            am_const.CONF_FOLDER_ID: "main",
            am_const.CONF_LABEL: "Dup",
            am_const.CONF_PATH: str(extra_dir),
            am_const.CONF_COVER_DEPTH: 1,
            am_const.CONF_SHOW_IN_ROOT: True,
        }
    )
    assert dup_err["errors"] == {am_const.CONF_FOLDER_ID: "folder_id_exists"}

    added = await opt.async_step_add_folder(
        {
            am_const.CONF_FOLDER_ID: "photos",
            am_const.CONF_LABEL: "Family Photos",
            am_const.CONF_PATH: str(extra_dir),
            am_const.CONF_COVER_DEPTH: 1,
            am_const.CONF_SHOW_IN_ROOT: True,
        }
    )
    assert added["type"] == "create_entry"
    entry.options = added["data"]
    assert "photos" in entry.options[am_const.CONF_FOLDERS]

    # 2) edit_folder -> edit_folder_detail (invalid path then valid update)
    assert (await opt.async_step_edit_folder(None))["type"] == "form"
    detail_form = await opt.async_step_edit_folder({am_const.CONF_FOLDER_ID: "photos"})
    assert detail_form["step_id"] == "edit_folder_detail"

    bad_edit = await opt.async_step_edit_folder_detail(
        {
            am_const.CONF_LABEL: "Updated Label",
            am_const.CONF_PATH: "not/abs",
            am_const.CONF_COVER_DEPTH: 3,
            am_const.CONF_SHOW_IN_ROOT: True,
        }
    )
    assert bad_edit["errors"] == {am_const.CONF_PATH: "not_absolute_path"}

    good_edit = await opt.async_step_edit_folder_detail(
        {
            am_const.CONF_LABEL: "Updated Photos",
            am_const.CONF_PATH: str(extra_dir),
            am_const.CONF_COVER_DEPTH: 3,
            am_const.CONF_SHOW_IN_ROOT: True,
        }
    )
    assert good_edit["type"] == "create_entry"
    entry.options = good_edit["data"]
    assert entry.options[am_const.CONF_FOLDERS]["photos"][am_const.CONF_LABEL] == "Updated Photos"

    # 3) remove_folder: remove two folders until 1 remains, then verify abort on last folder
    assert (await opt.async_step_remove_folder(None))["type"] == "form"
    rm1 = await opt.async_step_remove_folder({am_const.CONF_FOLDER_ID: "photos"})
    entry.options = rm1["data"]
    rm2 = await opt.async_step_remove_folder({am_const.CONF_FOLDER_ID: "sub_rule"})
    entry.options = rm2["data"]
    assert list(entry.options[am_const.CONF_FOLDERS]) == ["main"]

    rm_last = await opt.async_step_remove_folder(None)
    assert rm_last["type"] == "abort"
    assert rm_last["reason"] == "cannot_remove_last_folder"

    # 4) display_settings
    assert (await opt.async_step_display_settings(None))["type"] == "form"
    disp = await opt.async_step_display_settings(
        {
            am_const.CONF_NAME: "Pro Reader",
            am_const.CONF_SORT_ORDER: am_const.SORT_NATURAL_DESC,
            am_const.CONF_LIGHTBOX_SCOPE: am_const.LIGHTBOX_SCOPE_ALL,
            am_const.CONF_READING_DIRECTION: am_const.READING_RTL,
            am_const.CONF_FIT_MODE: am_const.FIT_WIDTH,
            am_const.CONF_SHOW_HIDDEN: True,
        }
    )
    assert disp["type"] == "create_entry"
    assert disp["data"][am_const.CONF_LIGHTBOX_SCOPE] == "all"
    assert entry.title == "Pro Reader"

    # 5) performance_settings
    assert (await opt.async_step_performance_settings(None))["type"] == "form"
    perf = await opt.async_step_performance_settings(
        {
            am_const.CONF_ENABLE_THUMBNAILS: False,
            am_const.CONF_THUMBNAIL_SIZE: 480,
            am_const.CONF_PRELOAD_PAGES: 4,
            am_const.CONF_ARCHIVE_CACHE_SIZE: 128,
            am_const.CONF_COVER_MAX_SUBDIRS: 6,
        }
    )
    assert perf["type"] == "create_entry"
    assert perf["data"][am_const.CONF_ENABLE_THUMBNAILS] is False

    # Edge cases on validation & empty folders options flow
    assert am_cf._validate_directory_sync("   ") == "path_not_found"
    entry.data = {am_const.CONF_NAME: "Empty", am_const.CONF_FOLDERS: {}}
    entry.options = {am_const.CONF_FOLDERS: {}}
    empty_menu = await opt.async_step_init()
    assert empty_menu["description_placeholders"]["folder_list"] == "—"
    assert (await opt.async_step_edit_folder())["reason"] == "no_folders"
    assert (await opt.async_step_edit_folder_detail())["reason"] == "no_folders"

    bad_add = await opt.async_step_add_folder(
        {
            am_const.CONF_FOLDER_ID: "../bad",
            am_const.CONF_LABEL: "",
            am_const.CONF_PATH: "rel/path",
            am_const.CONF_COVER_DEPTH: 1,
            am_const.CONF_SHOW_IN_ROOT: True,
        }
    )
    assert bad_add["errors"] == {
        am_const.CONF_PATH: "not_absolute_path",
        am_const.CONF_FOLDER_ID: "invalid_folder_id",
    }


def AsyncMock_noop():
    async def _noop(*_args: Any, **_kwargs: Any) -> None:
        return None

    return _noop


async def _yield_once() -> None:
    return None
