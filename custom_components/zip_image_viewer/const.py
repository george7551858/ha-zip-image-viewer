"""Constants for the Zip Image Viewer integration."""

from __future__ import annotations

from homeassistant.const import Platform

DOMAIN = "zip_image_viewer"
FRONTEND_VERSION = "1.1.0"

PLATFORMS: list[Platform] = [Platform.SENSOR, Platform.BUTTON]

# Configuration & option keys
CONF_NAME = "name"
CONF_FOLDERS = "folders"
CONF_ROOT_DIR = "root_dir"
CONF_FOLDER_ID = "folder_id"
CONF_LABEL = "label"
CONF_PATH = "path"
CONF_COVER_DEPTH = "cover_depth"
CONF_SHOW_IN_ROOT = "show_in_root"

CONF_SORT_ORDER = "sort_order"
CONF_LIGHTBOX_SCOPE = "lightbox_scope"
CONF_READING_DIRECTION = "default_reading_direction"
CONF_FIT_MODE = "default_fit_mode"
CONF_SHOW_HIDDEN = "show_hidden_files"

CONF_ENABLE_THUMBNAILS = "enable_thumbnails"
CONF_THUMBNAIL_SIZE = "thumbnail_size"
CONF_PRELOAD_PAGES = "preload_pages"
CONF_ARCHIVE_CACHE_SIZE = "archive_cache_size"
CONF_COVER_MAX_SUBDIRS = "cover_max_subdirs"

# Sort order options
SORT_NATURAL_ASC = "natural_asc"
SORT_NATURAL_DESC = "natural_desc"
SORT_MTIME_DESC = "mtime_desc"
SORT_MTIME_ASC = "mtime_asc"
SORT_ORDERS: tuple[str, ...] = (
    SORT_NATURAL_ASC,
    SORT_NATURAL_DESC,
    SORT_MTIME_DESC,
    SORT_MTIME_ASC,
)

# Lightbox scope options
LIGHTBOX_SCOPE_ZIP_IMAGE_VIEWER = "zip_image_viewer"
LIGHTBOX_SCOPE_ALL = "all"
LIGHTBOX_SCOPE_DISABLED = "disabled"
LIGHTBOX_SCOPES: tuple[str, ...] = (
    LIGHTBOX_SCOPE_ZIP_IMAGE_VIEWER,
    LIGHTBOX_SCOPE_ALL,
    LIGHTBOX_SCOPE_DISABLED,
)

# Reading direction options
READING_LTR = "ltr"
READING_RTL = "rtl"
READING_DIRECTIONS: tuple[str, ...] = (READING_LTR, READING_RTL)

# Fit mode options
FIT_CONTAIN = "contain"
FIT_WIDTH = "fit_width"
FIT_HEIGHT = "fit_height"
FIT_ORIGINAL = "original"
FIT_MODES: tuple[str, ...] = (
    FIT_CONTAIN,
    FIT_WIDTH,
    FIT_HEIGHT,
    FIT_ORIGINAL,
)

# Defaults
DEFAULT_NAME = "Zip Image Viewer"
DEFAULT_ROOT_DIR = "/media"
DEFAULT_COVER_DEPTH = 1
DEFAULT_SHOW_IN_ROOT = True
DEFAULT_SORT_ORDER = SORT_NATURAL_ASC
DEFAULT_LIGHTBOX_SCOPE = LIGHTBOX_SCOPE_ZIP_IMAGE_VIEWER
DEFAULT_READING_DIRECTION = READING_LTR
DEFAULT_FIT_MODE = FIT_CONTAIN
DEFAULT_SHOW_HIDDEN = False
DEFAULT_ENABLE_THUMBNAILS = True
DEFAULT_THUMBNAIL_SIZE = 360
DEFAULT_PRELOAD_PAGES = 2
DEFAULT_ARCHIVE_CACHE_SIZE = 512
DEFAULT_COVER_MAX_SUBDIRS = 5

# Cache & search bounds
MAX_COVER_CACHE = 1024
MAX_THUMB_CACHE = 256
SEARCH_MAX_DEPTH = 4
SEARCH_MAX_RESULTS = 100

# Supported archive extensions
ZIP_EXTENSIONS = frozenset({".cbz", ".zip"})
RAR_EXTENSIONS = frozenset({".cbr", ".rar"})
TAR_EXTENSIONS = frozenset({".cbt", ".tar"})
ARCHIVE_EXTENSIONS = ZIP_EXTENSIONS | RAR_EXTENSIONS | TAR_EXTENSIONS

# Supported image extensions & MIME overrides
IMAGE_EXTENSIONS = frozenset(
    {".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".avif"}
)

MIME_TYPE_OVERRIDES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".bmp": "image/bmp",
    ".avif": "image/avif",
}

# HTTP, frontend, WebSocket & service identifiers
API_URL_PREFIX = f"/api/{DOMAIN}/item"
API_ITEM_URL_PREFIX = f"/api/{DOMAIN}/item"
API_THUMB_URL_PREFIX = f"/api/{DOMAIN}/thumb"
FRONTEND_STATIC_URL = f"/{DOMAIN}"
FRONTEND_JS_URL = f"{FRONTEND_STATIC_URL}/media-lightbox.js"
WS_TYPE_GET_CONFIG = f"{DOMAIN}/get_config"

SERVICE_CLEAR_CACHE = "clear_cache"
SERVICE_RESCAN_FOLDERS = "rescan_folders"

# Repair issue keys
ISSUE_FOLDER_NOT_FOUND_PREFIX = "folder_not_found_"
ISSUE_RAR_TOOL_MISSING = "rar_tool_missing"
