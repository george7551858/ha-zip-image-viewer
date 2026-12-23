/**
 * Storage helpers, Home Assistant media browser context detection,
 * backend WebSocket config sync, and image URL/metadata resolution & preloading.
 */

import {
  CONFIG_SYNC_TTL_MS,
  FIT_MODES,
  LANDSCAPE_RATIO,
  STORAGE_KEYS,
  VALID_SCOPES,
} from "./constants.js";

export function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function isImageItem(item) {
  if (!item || !item.can_play) {
    return false;
  }
  if (item.media_class === "image") {
    return true;
  }
  return (
    typeof item.media_content_type === "string" &&
    item.media_content_type.startsWith("image/")
  );
}

export function findMediaBrowserPanel(event) {
  const path = typeof event.composedPath === "function" ? event.composedPath() : [];
  for (const node of path) {
    if (node && node.tagName && node.tagName.toLowerCase() === "ha-panel-media-browser") {
      return node;
    }
  }
  return null;
}

export function isZipImageViewerContext(currentItem, sourceUrl) {
  if (
    currentItem &&
    typeof currentItem.media_content_id === "string" &&
    currentItem.media_content_id.startsWith("media-source://zip_image_viewer")
  ) {
    return true;
  }
  if (typeof sourceUrl === "string") {
    try {
      const pathname = new URL(sourceUrl, window.location.origin).pathname;
      if (pathname.startsWith("/api/zip_image_viewer/")) {
        return true;
      }
    } catch {
      if (sourceUrl.startsWith("/api/zip_image_viewer/")) {
        return true;
      }
    }
  }
  return false;
}

export function findGlobalHass(currentHass) {
  if (currentHass) {
    return currentHass;
  }
  if (typeof document !== "undefined" && typeof document.querySelector === "function") {
    const haEl = document.querySelector("home-assistant");
    if (haEl && haEl.hass) {
      return haEl.hass;
    }
  }
  return null;
}

export async function syncBackendConfig(
  state,
  hass,
  { force = false, onConfigApplied } = {}
) {
  if (!hass || typeof hass.callWS !== "function") {
    return;
  }
  const now = Date.now();
  if (!force && state.lastConfigSync > 0 && now - state.lastConfigSync < CONFIG_SYNC_TTL_MS) {
    return;
  }
  state.lastConfigSync = now;
  try {
    const cfg = await hass.callWS({ type: "zip_image_viewer/get_config" });
    if (!cfg || typeof cfg !== "object") {
      return;
    }
    if (VALID_SCOPES.includes(cfg.lightbox_scope)) {
      state.lightboxScope = cfg.lightbox_scope;
      writeStorage(STORAGE_KEYS.scope, cfg.lightbox_scope);
    }
    if (typeof cfg.preload_pages === "number" && Number.isFinite(cfg.preload_pages)) {
      state.preloadPages = Math.max(0, Math.min(5, cfg.preload_pages));
    }
    if (readStorage(STORAGE_KEYS.rtl) === null && cfg.default_reading_direction) {
      state.rtl = cfg.default_reading_direction === "rtl";
    }
    if (readStorage(STORAGE_KEYS.fit) === null && FIT_MODES.includes(cfg.default_fit_mode)) {
      state.fitMode = cfg.default_fit_mode;
    }
    if (state.open && typeof onConfigApplied === "function") {
      onConfigApplied();
    }
  } catch {
    // backend WS command unavailable; use local defaults
  }
}

export function bootstrapBackendConfig(getHass, syncFn) {
  let attempts = 0;
  const trySync = () => {
    const hass = getHass();
    if (hass) {
      syncFn(hass, true);
      return;
    }
    attempts += 1;
    if (attempts < 15) {
      setTimeout(trySync, 500);
    }
  };
  if (typeof document !== "undefined" && typeof document.querySelector === "function") {
    trySync();
  }
}

export async function resolveItemUrl(state, item) {
  if (!item) {
    return null;
  }
  const id = item.media_content_id;
  if (state.urlCache.has(id)) {
    return state.urlCache.get(id);
  }
  if (!state.hass) {
    return item.thumbnail || null;
  }
  const promise = state.hass
    .callWS({
      type: "media_source/resolve_media",
      media_content_id: id,
    })
    .then((res) => (res && res.url ? res.url : null))
    .catch((err) => {
      state.urlCache.delete(id);
      throw err;
    });
  state.urlCache.set(id, promise);
  return promise;
}

export function loadImageMeta(state, url) {
  return new Promise((resolve, reject) => {
    const loader = new Image();
    loader.onload = () => {
      const meta = {
        url,
        width: loader.naturalWidth || 0,
        height: loader.naturalHeight || 0,
      };
      if (meta.width > 0 && meta.height > 0) {
        state.sizeCache.set(url, { width: meta.width, height: meta.height });
      }
      resolve(meta);
    };
    loader.onerror = () => reject(new Error("load_failed"));
    loader.src = url;
  });
}

export function isLandscape(meta) {
  return Boolean(
    meta &&
      meta.width > 0 &&
      meta.height > 0 &&
      meta.width > meta.height * LANDSCAPE_RATIO
  );
}

function preloadIndex(state, idx) {
  if (idx < 0 || idx >= state.items.length) {
    return;
  }
  const item = state.items[idx];
  resolveItemUrl(state, item)
    .then((url) => {
      if (url) {
        item.__resolvedUrl = url;
        loadImageMeta(state, url).catch(() => {});
      }
    })
    .catch(() => {});
}

export function preloadAround(state, centerIdx) {
  const ahead = state.preloadPages;
  for (let offset = 1; offset <= ahead; offset += 1) {
    preloadIndex(state, centerIdx + offset);
  }
  if (ahead > 0) {
    preloadIndex(state, centerIdx - 1);
  }
}

export function extractLightboxTarget(detail, currentItem) {
  const sourceUrl = detail.dialogParams.sourceUrl;
  const clickedTitle = detail.dialogParams.title;
  const children =
    currentItem && Array.isArray(currentItem.children)
      ? currentItem.children.filter(isImageItem)
      : [];

  if (children.length === 0) {
    return {
      items: [
        {
          media_content_id: sourceUrl,
          title: clickedTitle || "",
          media_content_type: detail.dialogParams.sourceType,
          can_play: true,
        },
      ],
      startIndex: 0,
    };
  }

  let startIndex = -1;
  let decodedPath = "";
  try {
    decodedPath = decodeURIComponent(
      new URL(sourceUrl, window.location.origin).pathname
    );
  } catch {
    decodedPath = "";
  }

  if (decodedPath) {
    startIndex = children.findIndex((item) => {
      const rel = (item.media_content_id || "").replace(
        /^media-source:\/\/[^/]+\//,
        ""
      );
      return (
        rel &&
        (decodedPath === `/api/zip_image_viewer/item/${rel}` ||
          decodedPath.endsWith(`/${rel}`))
      );
    });
  }
  if (startIndex === -1) {
    startIndex = children.findIndex((item) => item.title === clickedTitle);
  }
  if (startIndex === -1) {
    startIndex = 0;
  }

  return { items: children, startIndex };
}
