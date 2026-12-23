/**
 * Shared constants and configuration defaults for Zip Image Viewer Lightbox.
 */

export const STORAGE_KEYS = {
  rtl: "zip_image_viewer_lightbox_rtl",
  spread: "zip_image_viewer_lightbox_spread",
  fit: "zip_image_viewer_lightbox_fit",
  scope: "zip_image_viewer_lightbox_scope",
};

export const VALID_SCOPES = ["zip_image_viewer", "all", "disabled"];
export const FIT_MODES = ["contain", "fit_width", "fit_height", "original"];
export const VIEW_MODES = ["single", "spread", "scroll"];

export const CONFIG_SYNC_TTL_MS = 5000;
export const HUD_HIDE_DELAY_MS = 2500;
export const SLIDESHOW_INTERVAL_MS = 4000;

export const SWIPE_THRESHOLD_PX = 44;
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 5;
export const ZOOM_BUTTON_STEP = 0.35;
export const ZOOM_WHEEL_STEP = 0.22;
export const DOUBLE_TAP_ZOOM = 2.5;
export const LANDSCAPE_RATIO = 1.12;

export const CHROME_ELEMENT_IDS = new Set([
  "ziv-topbar",
  "ziv-bottombar",
  "ziv-prev",
  "ziv-next",
  "ziv-jump-popover",
  "ziv-help-popover",
]);
