"""Config flow and options flow for Zip Image Viewer."""

from __future__ import annotations

import copy
from pathlib import Path
from typing import Any

import voluptuous as vol

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlowWithReload,
)
from homeassistant.core import callback
from homeassistant.helpers.selector import (
    BooleanSelector,
    NumberSelector,
    NumberSelectorConfig,
    NumberSelectorMode,
    SelectOptionDict,
    SelectSelector,
    SelectSelectorConfig,
    SelectSelectorMode,
    TextSelector,
    TextSelectorConfig,
    TextSelectorType,
)

from .const import (
    CONF_ARCHIVE_CACHE_SIZE,
    CONF_COVER_DEPTH,
    CONF_COVER_MAX_SUBDIRS,
    CONF_ENABLE_THUMBNAILS,
    CONF_FIT_MODE,
    CONF_FOLDER_ID,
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
    DEFAULT_SHOW_HIDDEN,
    DEFAULT_SHOW_IN_ROOT,
    DEFAULT_SORT_ORDER,
    DEFAULT_THUMBNAIL_SIZE,
    DOMAIN,
    FIT_MODES,
    LIGHTBOX_SCOPES,
    READING_DIRECTIONS,
    SORT_ORDERS,
)
from .media_source import (
    detect_rar_tools,
    get_active_rar_backend,
    normalize_folders_dict,
)


def _validate_directory_sync(path_str: str) -> str | None:
    """Validate that path_str is an absolute existing directory (run in executor)."""
    cleaned = path_str.strip()
    if not cleaned:
        return "path_not_found"
    candidate = Path(cleaned)
    if not candidate.is_absolute():
        return "not_absolute_path"
    try:
        if not candidate.exists() or not candidate.is_dir():
            return "path_not_found"
    except OSError:
        return "path_not_found"
    return None


def _sanitize_folder_id(raw_id: str, path_str: str) -> tuple[str | None, str | None]:
    """Validate or derive a safe folder_id. Returns (folder_id, error_key)."""
    fid = raw_id.strip()
    if not fid:
        fid = Path(path_str.strip()).name.strip() or "media"
    if (
        "\x00" in fid
        or "/" in fid
        or "\\" in fid
        or fid in (".", "..")
    ):
        return None, "invalid_folder_id"
    return fid, None


def _default_options_payload(name: str, folders: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """Build default options mapping for a new config entry."""
    return {
        CONF_NAME: name,
        CONF_FOLDERS: copy.deepcopy(folders),
        CONF_SORT_ORDER: DEFAULT_SORT_ORDER,
        CONF_LIGHTBOX_SCOPE: DEFAULT_LIGHTBOX_SCOPE,
        CONF_READING_DIRECTION: DEFAULT_READING_DIRECTION,
        CONF_FIT_MODE: DEFAULT_FIT_MODE,
        CONF_SHOW_HIDDEN: DEFAULT_SHOW_HIDDEN,
        CONF_ENABLE_THUMBNAILS: DEFAULT_ENABLE_THUMBNAILS,
        CONF_THUMBNAIL_SIZE: DEFAULT_THUMBNAIL_SIZE,
        CONF_PRELOAD_PAGES: DEFAULT_PRELOAD_PAGES,
        CONF_ARCHIVE_CACHE_SIZE: DEFAULT_ARCHIVE_CACHE_SIZE,
        CONF_COVER_MAX_SUBDIRS: DEFAULT_COVER_MAX_SUBDIRS,
    }


def _merge_entry_settings(config_entry: ConfigEntry) -> dict[str, Any]:
    """Deep-merge config_entry.data and config_entry.options into a mutable dict."""
    merged: dict[str, Any] = copy.deepcopy(dict(config_entry.data))
    merged.update(copy.deepcopy(dict(config_entry.options)))
    merged[CONF_NAME] = str(merged.get(CONF_NAME, DEFAULT_NAME)).strip() or DEFAULT_NAME
    merged[CONF_FOLDERS] = normalize_folders_dict(
        merged.get(CONF_FOLDERS),
        fallback_root=merged.get(CONF_ROOT_DIR),
    )
    merged.setdefault(CONF_SORT_ORDER, DEFAULT_SORT_ORDER)
    merged.setdefault(CONF_LIGHTBOX_SCOPE, DEFAULT_LIGHTBOX_SCOPE)
    merged.setdefault(CONF_READING_DIRECTION, DEFAULT_READING_DIRECTION)
    merged.setdefault(CONF_FIT_MODE, DEFAULT_FIT_MODE)
    merged.setdefault(CONF_SHOW_HIDDEN, DEFAULT_SHOW_HIDDEN)
    merged.setdefault(CONF_ENABLE_THUMBNAILS, DEFAULT_ENABLE_THUMBNAILS)
    merged.setdefault(CONF_THUMBNAIL_SIZE, DEFAULT_THUMBNAIL_SIZE)
    merged.setdefault(CONF_PRELOAD_PAGES, DEFAULT_PRELOAD_PAGES)
    merged.setdefault(CONF_ARCHIVE_CACHE_SIZE, DEFAULT_ARCHIVE_CACHE_SIZE)
    merged.setdefault(CONF_COVER_MAX_SUBDIRS, DEFAULT_COVER_MAX_SUBDIRS)
    return merged


def _build_folder_schema(
    *,
    include_folder_id: bool,
    include_label: bool,
    defaults: dict[str, Any],
) -> vol.Schema:
    """Build voluptuous schema for adding or editing a folder."""
    fields: dict[Any, Any] = {}
    if include_folder_id:
        fields[vol.Optional(CONF_FOLDER_ID, default=defaults.get(CONF_FOLDER_ID, ""))] = (
            TextSelector(TextSelectorConfig(type=TextSelectorType.TEXT))
        )
    if include_label:
        fields[vol.Optional(CONF_LABEL, default=defaults.get(CONF_LABEL, ""))] = (
            TextSelector(TextSelectorConfig(type=TextSelectorType.TEXT))
        )
    fields[vol.Required(CONF_PATH, default=defaults.get(CONF_PATH, ""))] = TextSelector(
        TextSelectorConfig(type=TextSelectorType.TEXT)
    )
    fields[
        vol.Required(
            CONF_COVER_DEPTH,
            default=int(defaults.get(CONF_COVER_DEPTH, DEFAULT_COVER_DEPTH)),
        )
    ] = NumberSelector(
        NumberSelectorConfig(min=0, max=5, step=1, mode=NumberSelectorMode.SLIDER)
    )
    fields[
        vol.Required(
            CONF_SHOW_IN_ROOT,
            default=bool(defaults.get(CONF_SHOW_IN_ROOT, DEFAULT_SHOW_IN_ROOT)),
        )
    ] = BooleanSelector()
    return vol.Schema(fields)


class ZipImageViewerConfigFlow(ConfigFlow, domain=DOMAIN):
    """Handle config flow for Zip Image Viewer."""

    VERSION = 1
    MINOR_VERSION = 1

    def __init__(self) -> None:
        """Initialize the config flow."""
        self._pending_entry: tuple[str, dict[str, Any], dict[str, Any]] | None = None

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Handle initial UI setup wizard."""
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()

        errors: dict[str, str] = {}
        defaults: dict[str, Any] = {
            CONF_NAME: DEFAULT_NAME,
            CONF_FOLDER_ID: "",
            CONF_PATH: "",
            CONF_COVER_DEPTH: DEFAULT_COVER_DEPTH,
            CONF_SHOW_IN_ROOT: DEFAULT_SHOW_IN_ROOT,
        }

        if user_input is not None:
            defaults.update(user_input)
            name = str(user_input.get(CONF_NAME, DEFAULT_NAME)).strip() or DEFAULT_NAME
            raw_path = str(user_input.get(CONF_PATH, "")).strip()
            raw_fid = str(user_input.get(CONF_FOLDER_ID, ""))

            path_err = await self.hass.async_add_executor_job(
                _validate_directory_sync, raw_path
            )
            if path_err:
                errors[CONF_PATH] = path_err

            folder_id, fid_err = _sanitize_folder_id(raw_fid, raw_path)
            if fid_err:
                errors[CONF_FOLDER_ID] = fid_err

            if not errors and folder_id is not None:
                folders = {
                    folder_id: {
                        CONF_LABEL: folder_id,
                        CONF_PATH: raw_path,
                        CONF_COVER_DEPTH: int(
                            user_input.get(CONF_COVER_DEPTH, DEFAULT_COVER_DEPTH)
                        ),
                        CONF_SHOW_IN_ROOT: bool(
                            user_input.get(CONF_SHOW_IN_ROOT, DEFAULT_SHOW_IN_ROOT)
                        ),
                    }
                }
                data = {
                    CONF_NAME: name,
                    CONF_FOLDERS: copy.deepcopy(folders),
                }
                options = _default_options_payload(name, folders)
                detected_rar = await self.hass.async_add_executor_job(detect_rar_tools)
                if get_active_rar_backend(detected_rar) is None:
                    self._pending_entry = (name, data, options)
                    return await self.async_step_missing_rar_tool()
                return self.async_create_entry(
                    title=name,
                    data=data,
                    options=options,
                )

        schema = vol.Schema(
            {
                vol.Required(CONF_NAME, default=defaults[CONF_NAME]): TextSelector(
                    TextSelectorConfig(type=TextSelectorType.TEXT)
                ),
                vol.Optional(
                    CONF_FOLDER_ID, default=defaults[CONF_FOLDER_ID]
                ): TextSelector(TextSelectorConfig(type=TextSelectorType.TEXT)),
                vol.Required(CONF_PATH, default=defaults[CONF_PATH]): TextSelector(
                    TextSelectorConfig(type=TextSelectorType.TEXT)
                ),
                vol.Required(
                    CONF_COVER_DEPTH, default=int(defaults[CONF_COVER_DEPTH])
                ): NumberSelector(
                    NumberSelectorConfig(
                        min=0, max=5, step=1, mode=NumberSelectorMode.SLIDER
                    )
                ),
                vol.Required(
                    CONF_SHOW_IN_ROOT, default=bool(defaults[CONF_SHOW_IN_ROOT])
                ): BooleanSelector(),
            }
        )
        return self.async_show_form(
            step_id="user",
            data_schema=schema,
            errors=errors,
        )

    async def async_step_missing_rar_tool(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Warn user during setup when no RAR/CBR extraction binary is installed."""
        return self.async_show_menu(
            step_id="missing_rar_tool",
            menu_options=["recheck_rar_tool", "continue_without_rar"],
        )

    async def async_step_recheck_rar_tool(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Re-check host for RAR/CBR extraction binaries and finish if found."""
        if self._pending_entry is None:
            return await self.async_step_user()
        detected_rar = await self.hass.async_add_executor_job(detect_rar_tools)
        if get_active_rar_backend(detected_rar) is not None:
            name, data, options = self._pending_entry
            self._pending_entry = None
            return self.async_create_entry(title=name, data=data, options=options)
        return await self.async_step_missing_rar_tool()

    async def async_step_continue_without_rar(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Finish setup without RAR/CBR extraction tool (ZIP/CBZ/TAR/CBT still work)."""
        if self._pending_entry is None:
            return await self.async_step_user()
        name, data, options = self._pending_entry
        self._pending_entry = None
        return self.async_create_entry(title=name, data=data, options=options)

    async def async_step_import(
        self, import_data: dict[str, Any]
    ) -> ConfigFlowResult:
        """Import legacy YAML configuration once without overwriting UI edits."""
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()

        name = str(import_data.get(CONF_NAME, DEFAULT_NAME)).strip() or DEFAULT_NAME
        folders = normalize_folders_dict(
            import_data.get(CONF_FOLDERS),
            fallback_root=import_data.get(CONF_ROOT_DIR),
        )
        data = {
            CONF_NAME: name,
            CONF_FOLDERS: copy.deepcopy(folders),
        }
        options = _default_options_payload(name, folders)
        return self.async_create_entry(
            title=name,
            data=data,
            options=options,
        )

    async def async_step_reconfigure(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Handle reconfiguration of primary integration display settings."""
        entry = self._get_reconfigure_entry()
        merged = _merge_entry_settings(entry)

        if user_input is not None:
            new_name = (
                str(user_input.get(CONF_NAME, DEFAULT_NAME)).strip() or DEFAULT_NAME
            )
            new_sort = str(user_input.get(CONF_SORT_ORDER, DEFAULT_SORT_ORDER))
            new_dir = str(
                user_input.get(CONF_READING_DIRECTION, DEFAULT_READING_DIRECTION)
            )
            updated_options = copy.deepcopy(merged)
            updated_options[CONF_NAME] = new_name
            updated_options[CONF_SORT_ORDER] = new_sort
            updated_options[CONF_READING_DIRECTION] = new_dir

            return self.async_update_reload_and_abort(
                entry,
                title=new_name,
                data_updates={CONF_NAME: new_name},
                options=updated_options,
                reason="reconfigure_successful",
            )

        schema = vol.Schema(
            {
                vol.Required(CONF_NAME, default=merged[CONF_NAME]): TextSelector(
                    TextSelectorConfig(type=TextSelectorType.TEXT)
                ),
                vol.Required(
                    CONF_SORT_ORDER, default=merged[CONF_SORT_ORDER]
                ): SelectSelector(
                    SelectSelectorConfig(
                        options=list(SORT_ORDERS),
                        translation_key="sort_order",
                        mode=SelectSelectorMode.DROPDOWN,
                    )
                ),
                vol.Required(
                    CONF_LIGHTBOX_SCOPE, default=merged[CONF_LIGHTBOX_SCOPE]
                ): SelectSelector(
                    SelectSelectorConfig(
                        options=list(LIGHTBOX_SCOPES),
                        translation_key="lightbox_scope",
                        mode=SelectSelectorMode.DROPDOWN,
                    )
                ),
                vol.Required(
                    CONF_READING_DIRECTION, default=merged[CONF_READING_DIRECTION]
                ): SelectSelector(
                    SelectSelectorConfig(
                        options=list(READING_DIRECTIONS),
                        translation_key="reading_direction",
                        mode=SelectSelectorMode.DROPDOWN,
                    )
                ),
            }
        )
        return self.async_show_form(
            step_id="reconfigure",
            data_schema=schema,
        )

    @staticmethod
    @callback
    def async_get_options_flow(
        config_entry: ConfigEntry,
    ) -> ZipImageViewerOptionsFlow:
        """Return the Zip Image Viewer options flow."""
        return ZipImageViewerOptionsFlow()


class ZipImageViewerOptionsFlow(OptionsFlowWithReload):
    """Handle Zip Image Viewer multi-step options menu."""

    _edit_folder_id: str | None = None

    def _merged_settings(self) -> dict[str, Any]:
        """Return a deep copy of merged data and options."""
        return _merge_entry_settings(self.config_entry)

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Show the main settings menu."""
        merged = self._merged_settings()
        folders: dict[str, dict[str, Any]] = merged[CONF_FOLDERS]
        if folders:
            folder_lines = "\n".join(
                f"• {cfg[CONF_LABEL]} (`{cfg[CONF_PATH]}`)"
                for cfg in folders.values()
            )
        else:
            folder_lines = "—"

        detected_rar = await self.hass.async_add_executor_job(detect_rar_tools)
        rar_backend = get_active_rar_backend(detected_rar) or "—"

        return self.async_show_menu(
            step_id="init",
            menu_options=[
                "add_folder",
                "edit_folder",
                "remove_folder",
                "display_settings",
                "performance_settings",
            ],
            description_placeholders={
                "folder_count": str(len(folders)),
                "folder_list": folder_lines,
                "rar_tool": rar_backend,
            },
        )

    async def async_step_add_folder(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Add a new media folder."""
        merged = self._merged_settings()
        folders: dict[str, dict[str, Any]] = merged[CONF_FOLDERS]
        errors: dict[str, str] = {}
        defaults: dict[str, Any] = {
            CONF_FOLDER_ID: "",
            CONF_LABEL: "",
            CONF_PATH: "",
            CONF_COVER_DEPTH: DEFAULT_COVER_DEPTH,
            CONF_SHOW_IN_ROOT: DEFAULT_SHOW_IN_ROOT,
        }

        if user_input is not None:
            defaults.update(user_input)
            raw_path = str(user_input.get(CONF_PATH, "")).strip()
            raw_fid = str(user_input.get(CONF_FOLDER_ID, ""))
            raw_label = str(user_input.get(CONF_LABEL, "")).strip()

            path_err = await self.hass.async_add_executor_job(
                _validate_directory_sync, raw_path
            )
            if path_err:
                errors[CONF_PATH] = path_err

            folder_id, fid_err = _sanitize_folder_id(raw_fid, raw_path)
            if fid_err:
                errors[CONF_FOLDER_ID] = fid_err
            elif folder_id is not None and folder_id in folders:
                errors[CONF_FOLDER_ID] = "folder_id_exists"

            if not errors and folder_id is not None:
                folders[folder_id] = {
                    CONF_LABEL: raw_label or folder_id,
                    CONF_PATH: raw_path,
                    CONF_COVER_DEPTH: int(
                        user_input.get(CONF_COVER_DEPTH, DEFAULT_COVER_DEPTH)
                    ),
                    CONF_SHOW_IN_ROOT: bool(
                        user_input.get(CONF_SHOW_IN_ROOT, DEFAULT_SHOW_IN_ROOT)
                    ),
                }
                merged[CONF_FOLDERS] = folders
                return self.async_create_entry(title="", data=merged)

        return self.async_show_form(
            step_id="add_folder",
            data_schema=_build_folder_schema(
                include_folder_id=True,
                include_label=True,
                defaults=defaults,
            ),
            errors=errors,
        )

    async def async_step_edit_folder(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Select a configured folder to edit."""
        merged = self._merged_settings()
        folders: dict[str, dict[str, Any]] = merged[CONF_FOLDERS]
        if not folders:
            return self.async_abort(reason="no_folders")

        if user_input is not None:
            selected_id = str(user_input[CONF_FOLDER_ID])
            if selected_id in folders:
                self._edit_folder_id = selected_id
                return await self.async_step_edit_folder_detail()

        options = [
            SelectOptionDict(
                value=fid,
                label=f"{cfg[CONF_LABEL]} ({cfg[CONF_PATH]})",
            )
            for fid, cfg in folders.items()
        ]
        schema = vol.Schema(
            {
                vol.Required(CONF_FOLDER_ID, default=next(iter(folders))): SelectSelector(
                    SelectSelectorConfig(
                        options=options,
                        mode=SelectSelectorMode.DROPDOWN,
                    )
                )
            }
        )
        return self.async_show_form(
            step_id="edit_folder",
            data_schema=schema,
        )

    async def async_step_edit_folder_detail(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Edit details of the selected folder while keeping its folder_id stable."""
        merged = self._merged_settings()
        folders: dict[str, dict[str, Any]] = merged[CONF_FOLDERS]
        folder_id = self._edit_folder_id
        if not folder_id or folder_id not in folders:
            return self.async_abort(reason="no_folders")

        current = folders[folder_id]
        errors: dict[str, str] = {}
        defaults: dict[str, Any] = {
            CONF_LABEL: current[CONF_LABEL],
            CONF_PATH: current[CONF_PATH],
            CONF_COVER_DEPTH: current[CONF_COVER_DEPTH],
            CONF_SHOW_IN_ROOT: current[CONF_SHOW_IN_ROOT],
        }

        if user_input is not None:
            defaults.update(user_input)
            raw_path = str(user_input.get(CONF_PATH, "")).strip()
            raw_label = str(user_input.get(CONF_LABEL, "")).strip()

            path_err = await self.hass.async_add_executor_job(
                _validate_directory_sync, raw_path
            )
            if path_err:
                errors[CONF_PATH] = path_err

            if not errors:
                folders[folder_id] = {
                    CONF_LABEL: raw_label or folder_id,
                    CONF_PATH: raw_path,
                    CONF_COVER_DEPTH: int(
                        user_input.get(CONF_COVER_DEPTH, DEFAULT_COVER_DEPTH)
                    ),
                    CONF_SHOW_IN_ROOT: bool(
                        user_input.get(CONF_SHOW_IN_ROOT, DEFAULT_SHOW_IN_ROOT)
                    ),
                }
                merged[CONF_FOLDERS] = folders
                return self.async_create_entry(title="", data=merged)

        return self.async_show_form(
            step_id="edit_folder_detail",
            data_schema=_build_folder_schema(
                include_folder_id=False,
                include_label=True,
                defaults=defaults,
            ),
            errors=errors,
            description_placeholders={"folder_id": folder_id},
        )

    async def async_step_remove_folder(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Remove a configured folder (at least one folder must remain)."""
        merged = self._merged_settings()
        folders: dict[str, dict[str, Any]] = merged[CONF_FOLDERS]
        if len(folders) <= 1:
            return self.async_abort(reason="cannot_remove_last_folder")

        errors: dict[str, str] = {}
        if user_input is not None:
            target_id = str(user_input[CONF_FOLDER_ID])
            if len(folders) <= 1:
                errors["base"] = "cannot_remove_last_folder"
            elif target_id in folders:
                folders.pop(target_id)
                merged[CONF_FOLDERS] = folders
                return self.async_create_entry(title="", data=merged)

        options = [
            SelectOptionDict(
                value=fid,
                label=f"{cfg[CONF_LABEL]} ({cfg[CONF_PATH]})",
            )
            for fid, cfg in folders.items()
        ]
        schema = vol.Schema(
            {
                vol.Required(CONF_FOLDER_ID, default=next(iter(folders))): SelectSelector(
                    SelectSelectorConfig(
                        options=options,
                        mode=SelectSelectorMode.DROPDOWN,
                    )
                )
            }
        )
        return self.async_show_form(
            step_id="remove_folder",
            data_schema=schema,
            errors=errors,
        )

    async def async_step_display_settings(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Configure display name, sorting, reading direction, fit mode, and hidden files."""
        merged = self._merged_settings()

        if user_input is not None:
            new_name = (
                str(user_input.get(CONF_NAME, DEFAULT_NAME)).strip() or DEFAULT_NAME
            )
            merged[CONF_NAME] = new_name
            merged[CONF_SORT_ORDER] = str(
                user_input.get(CONF_SORT_ORDER, DEFAULT_SORT_ORDER)
            )
            merged[CONF_LIGHTBOX_SCOPE] = str(
                user_input.get(CONF_LIGHTBOX_SCOPE, DEFAULT_LIGHTBOX_SCOPE)
            )
            merged[CONF_READING_DIRECTION] = str(
                user_input.get(CONF_READING_DIRECTION, DEFAULT_READING_DIRECTION)
            )
            merged[CONF_FIT_MODE] = str(
                user_input.get(CONF_FIT_MODE, DEFAULT_FIT_MODE)
            )
            merged[CONF_SHOW_HIDDEN] = bool(
                user_input.get(CONF_SHOW_HIDDEN, DEFAULT_SHOW_HIDDEN)
            )
            self.hass.config_entries.async_update_entry(
                self.config_entry,
                title=new_name,
            )
            return self.async_create_entry(title="", data=merged)

        schema = vol.Schema(
            {
                vol.Required(CONF_NAME, default=merged[CONF_NAME]): TextSelector(
                    TextSelectorConfig(type=TextSelectorType.TEXT)
                ),
                vol.Required(
                    CONF_SORT_ORDER, default=merged[CONF_SORT_ORDER]
                ): SelectSelector(
                    SelectSelectorConfig(
                        options=list(SORT_ORDERS),
                        translation_key="sort_order",
                        mode=SelectSelectorMode.DROPDOWN,
                    )
                ),
                vol.Required(
                    CONF_LIGHTBOX_SCOPE, default=merged[CONF_LIGHTBOX_SCOPE]
                ): SelectSelector(
                    SelectSelectorConfig(
                        options=list(LIGHTBOX_SCOPES),
                        translation_key="lightbox_scope",
                        mode=SelectSelectorMode.DROPDOWN,
                    )
                ),
                vol.Required(
                    CONF_READING_DIRECTION, default=merged[CONF_READING_DIRECTION]
                ): SelectSelector(
                    SelectSelectorConfig(
                        options=list(READING_DIRECTIONS),
                        translation_key="reading_direction",
                        mode=SelectSelectorMode.DROPDOWN,
                    )
                ),
                vol.Required(
                    CONF_FIT_MODE, default=merged[CONF_FIT_MODE]
                ): SelectSelector(
                    SelectSelectorConfig(
                        options=list(FIT_MODES),
                        translation_key="fit_mode",
                        mode=SelectSelectorMode.DROPDOWN,
                    )
                ),
                vol.Required(
                    CONF_SHOW_HIDDEN, default=bool(merged[CONF_SHOW_HIDDEN])
                ): BooleanSelector(),
            }
        )
        return self.async_show_form(
            step_id="display_settings",
            data_schema=schema,
        )

    async def async_step_performance_settings(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Configure thumbnailing, preloading, and cache limits."""
        merged = self._merged_settings()

        if user_input is not None:
            merged[CONF_ENABLE_THUMBNAILS] = bool(
                user_input.get(CONF_ENABLE_THUMBNAILS, DEFAULT_ENABLE_THUMBNAILS)
            )
            merged[CONF_THUMBNAIL_SIZE] = int(
                user_input.get(CONF_THUMBNAIL_SIZE, DEFAULT_THUMBNAIL_SIZE)
            )
            merged[CONF_PRELOAD_PAGES] = int(
                user_input.get(CONF_PRELOAD_PAGES, DEFAULT_PRELOAD_PAGES)
            )
            merged[CONF_ARCHIVE_CACHE_SIZE] = int(
                user_input.get(CONF_ARCHIVE_CACHE_SIZE, DEFAULT_ARCHIVE_CACHE_SIZE)
            )
            merged[CONF_COVER_MAX_SUBDIRS] = int(
                user_input.get(CONF_COVER_MAX_SUBDIRS, DEFAULT_COVER_MAX_SUBDIRS)
            )
            return self.async_create_entry(title="", data=merged)

        schema = vol.Schema(
            {
                vol.Required(
                    CONF_ENABLE_THUMBNAILS,
                    default=bool(merged[CONF_ENABLE_THUMBNAILS]),
                ): BooleanSelector(),
                vol.Required(
                    CONF_THUMBNAIL_SIZE,
                    default=int(merged[CONF_THUMBNAIL_SIZE]),
                ): NumberSelector(
                    NumberSelectorConfig(
                        min=180,
                        max=800,
                        step=20,
                        unit_of_measurement="px",
                        mode=NumberSelectorMode.SLIDER,
                    )
                ),
                vol.Required(
                    CONF_PRELOAD_PAGES,
                    default=int(merged[CONF_PRELOAD_PAGES]),
                ): NumberSelector(
                    NumberSelectorConfig(
                        min=0,
                        max=5,
                        step=1,
                        mode=NumberSelectorMode.SLIDER,
                    )
                ),
                vol.Required(
                    CONF_ARCHIVE_CACHE_SIZE,
                    default=int(merged[CONF_ARCHIVE_CACHE_SIZE]),
                ): NumberSelector(
                    NumberSelectorConfig(
                        min=64,
                        max=2048,
                        step=64,
                        mode=NumberSelectorMode.BOX,
                    )
                ),
                vol.Required(
                    CONF_COVER_MAX_SUBDIRS,
                    default=int(merged[CONF_COVER_MAX_SUBDIRS]),
                ): NumberSelector(
                    NumberSelectorConfig(
                        min=1,
                        max=20,
                        step=1,
                        mode=NumberSelectorMode.SLIDER,
                    )
                ),
            }
        )
        return self.async_show_form(
            step_id="performance_settings",
            data_schema=schema,
        )
