/**
 * Zip Image Viewer — Pro Image & Comic Lightbox
 * Modular ES Module entrypoint: coordinates state, 1P/2P smart spread navigation,
 * lifecycle management, and Home Assistant media browser dialog interception.
 */

import { FIT_MODES, STORAGE_KEYS, VALID_SCOPES, VIEW_MODES } from "./constants.js";
import { createInputController } from "./gestures.js";
import {
  bootstrapBackendConfig,
  extractLightboxTarget,
  findGlobalHass,
  findMediaBrowserPanel,
  isLandscape,
  isZipImageViewerContext,
  loadImageMeta,
  preloadAround,
  readStorage,
  resolveItemUrl,
  syncBackendConfig,
  writeStorage,
} from "./media.js";
import { createScrollController } from "./scroll.js";
import { createHostOverlay } from "./template.js";
import { createUIController } from "./ui.js";
import {
  createHistoryGuard,
  createScrollLock,
  resetZoom,
  setZoom,
  toggleDoubleTapZoom,
} from "./viewport.js";

function installLightbox() {
  let hostEl = null;
  let els = {};

  const savedFit = readStorage(STORAGE_KEYS.fit);
  const savedScope = readStorage(STORAGE_KEYS.scope);
  const savedSpread = readStorage(STORAGE_KEYS.spread);
  const initialViewMode = VIEW_MODES.includes(savedSpread)
    ? savedSpread
    : savedSpread === "true"
      ? "spread"
      : "single";

  const state = {
    open: false,
    hass: null,
    items: [],
    index: 0,
    displayedCount: 1,
    currentUrl: null,
    currentUrl2: null,
    rtl: readStorage(STORAGE_KEYS.rtl) === "true",
    viewMode: initialViewMode,
    fitMode: FIT_MODES.includes(savedFit) ? savedFit : "contain",
    lightboxScope: VALID_SCOPES.includes(savedScope)
      ? savedScope
      : "zip_image_viewer",
    preloadPages: 2,
    zoom: 1,
    panX: 0,
    panY: 0,
    hudVisible: true,
    slideshow: false,
    helpOpen: false,
    jumpOpen: false,
    scrubbing: false,
    urlCache: new Map(),
    sizeCache: new Map(),
    pageHistory: [],
    renderToken: 0,
    lastConfigSync: 0,
    historyPushed: false,
    ignoringNextPopState: false,
  };

  const scrollLock = createScrollLock();
  const historyGuard = createHistoryGuard(state, () =>
    closeLightbox({ fromPopState: true })
  );

  const ui = createUIController({
    state,
    getEls: () => els,
    getHostEl: () => hostEl,
    onSlideshowTick: () => {
      if (state.viewMode === "scroll") {
        const nextIdx =
          state.index + 1 >= state.items.length ? 0 : state.index + 1;
        scrollCtrl.scrollToIndex(nextIdx, { smooth: true });
        return;
      }
      const nextIdx = state.index + state.displayedCount;
      if (nextIdx >= state.items.length) {
        state.pageHistory = [];
        goTo(0);
      } else {
        pushPageHistory();
        goTo(nextIdx);
      }
    },
  });

  const scrollCtrl = createScrollController({
    state,
    getEls: () => els,
    ui,
  });

  function syncConfig(hass, force = false) {
    return syncBackendConfig(state, hass, {
      force,
      onConfigApplied: () => {
        ui.applyLocalizedUI();
        ui.applyFitClass();
        ui.updateDirectionUI();
      },
    });
  }

  function pushPageHistory() {
    state.pageHistory.push({
      index: state.index,
      count: state.displayedCount,
    });
  }

  function stepLogical(delta) {
    if (state.viewMode === "scroll") {
      const target = Math.max(
        0,
        Math.min(state.items.length - 1, state.index + (delta > 0 ? 1 : -1))
      );
      if (target !== state.index) {
        scrollCtrl.scrollToIndex(target, { smooth: true });
      }
      return;
    }
    const isSpread = state.viewMode === "spread";
    if (delta > 0) {
      const target = state.index + state.displayedCount;
      if (target < state.items.length) {
        pushPageHistory();
        goTo(target);
      }
      return;
    }
    if (delta < 0 && state.index > 0) {
      let prev = null;
      while (state.pageHistory.length > 0) {
        const candidate = state.pageHistory.pop();
        if (candidate && candidate.index < state.index) {
          prev = candidate;
          break;
        }
      }
      if (prev) {
        goTo(prev.index, { maxCount: prev.count });
        return;
      }

      const backStep = isSpread && state.index >= 2 ? 2 : 1;
      let target = Math.max(0, state.index - backStep);
      // Avoid stranding a landscape page paired with the one we stepped back from
      if (isSpread && backStep === 2) {
        const cachedMeta =
          state.items[target] &&
          state.sizeCache.get(state.items[target].__resolvedUrl);
        if (cachedMeta && isLandscape(cachedMeta)) {
          target = state.index - 1;
        }
      }
      goTo(target, { maxCount: state.index - target });
    }
  }

  function stepByVisualSide(side) {
    if (state.rtl) {
      stepLogical(side === "left" ? 1 : -1);
    } else {
      stepLogical(side === "right" ? 1 : -1);
    }
  }

  async function goTo(newIndex, options = {}) {
    if (!state.open || newIndex < 0 || newIndex >= state.items.length) {
      return;
    }
    if (state.viewMode === "scroll") {
      scrollCtrl.scrollToIndex(newIndex);
      return;
    }
    const maxCount =
      options && typeof options.maxCount === "number" ? options.maxCount : 2;
    state.index = newIndex;
    state.displayedCount = 1;
    resetZoom(state, els);
    els.errorBanner.style.display = "none";

    const token = ++state.renderToken;
    const item = state.items[newIndex];

    ui.updateCounterAndScrubber();
    ui.updateNavButtons();
    els.spinner.style.display = "block";
    els.inner.style.opacity = "0.35";

    try {
      const url1 = await resolveItemUrl(state, item);
      if (token !== state.renderToken || !state.open) {
        return;
      }
      if (!url1) {
        els.spinner.style.display = "none";
        els.errorBanner.textContent = ui.t("loadError");
        els.errorBanner.style.display = "block";
        return;
      }
      item.__resolvedUrl = url1;
      const meta1 = await loadImageMeta(state, url1);
      if (token !== state.renderToken || !state.open) {
        return;
      }

      let meta2 = null;
      if (
        state.viewMode === "spread" &&
        maxCount >= 2 &&
        newIndex + 1 < state.items.length &&
        !isLandscape(meta1)
      ) {
        try {
          const item2 = state.items[newIndex + 1];
          const url2 = await resolveItemUrl(state, item2);
          if (url2 && token === state.renderToken && state.open) {
            item2.__resolvedUrl = url2;
            const candidate = await loadImageMeta(state, url2);
            if (!isLandscape(candidate)) {
              meta2 = candidate;
            }
          }
        } catch {
          meta2 = null;
        }
      }

      if (token !== state.renderToken || !state.open) {
        return;
      }

      state.currentUrl = meta1.url;
      els.img1.src = meta1.url;
      els.img1.alt = item.title || "";
      els.img1.style.display = "block";

      if (meta2) {
        state.currentUrl2 = meta2.url;
        els.img2.src = meta2.url;
        els.img2.alt = state.items[newIndex + 1].title || "";
        els.img2.style.display = "block";
        state.displayedCount = 2;
      } else {
        state.currentUrl2 = null;
        els.img2.removeAttribute("src");
        els.img2.style.display = "none";
        state.displayedCount = 1;
      }

      els.inner.classList.toggle("is-spread", state.displayedCount === 2);
      els.inner.style.opacity = "1";
      els.spinner.style.display = "none";
      if (state.fitMode === "fit_width" || state.fitMode === "original") {
        els.stage.scrollTop = 0;
      }

      ui.updateCounterAndScrubber();
      ui.updateNavButtons();
      preloadAround(state, newIndex + state.displayedCount - 1);
    } catch {
      if (token === state.renderToken && state.open) {
        els.spinner.style.display = "none";
        els.inner.style.opacity = "1";
        els.errorBanner.textContent = ui.t("loadError");
        els.errorBanner.style.display = "block";
      }
    }
  }

  const actions = {
    closeLightbox: () => closeLightbox(),
    stepLogical,
    stepByVisualSide,
    jumpToIndex(idx) {
      state.pageHistory = [];
      goTo(idx);
    },
    toggleReadingDirection() {
      state.rtl = !state.rtl;
      writeStorage(STORAGE_KEYS.rtl, state.rtl);
      ui.updateDirectionUI();
      ui.bumpHud();
    },
    toggleSpreadMode() {
      const idx = VIEW_MODES.indexOf(state.viewMode);
      state.viewMode = VIEW_MODES[(idx + 1) % VIEW_MODES.length];
      writeStorage(STORAGE_KEYS.spread, state.viewMode);
      resetZoom(state, els);
      ui.updateSpreadUI();
      state.pageHistory = [];
      if (state.viewMode === "scroll") {
        scrollCtrl.build(state.index);
      } else {
        scrollCtrl.clear();
        goTo(state.index);
      }
      ui.bumpHud();
    },
    scrollPageDown() {
      scrollCtrl.scrollByViewport(1);
    },
    cycleFitMode() {
      const idx = FIT_MODES.indexOf(state.fitMode);
      state.fitMode = FIT_MODES[(idx + 1) % FIT_MODES.length];
      writeStorage(STORAGE_KEYS.fit, state.fitMode);
      resetZoom(state, els);
      ui.applyFitClass();
      ui.bumpHud();
    },
    zoomBy(delta, shouldBumpHud = false) {
      setZoom(state, els, state.zoom + delta);
      if (shouldBumpHud) {
        ui.bumpHud();
      }
    },
    setZoomLevel(level) {
      setZoom(state, els, level);
    },
    resetZoomAndBump() {
      resetZoom(state, els);
      ui.bumpHud();
    },
    toggleDoubleTapZoom(clientX, clientY) {
      toggleDoubleTapZoom(state, els, clientX, clientY);
    },
  };

  const input = createInputController({
    state,
    getEls: () => els,
    ui,
    actions,
  });

  function ensureOverlay() {
    if (hostEl) {
      return;
    }
    const created = createHostOverlay();
    hostEl = created.hostEl;
    els = created.els;
    input.bindOverlayEvents(els);
    scrollCtrl.bindStageScroll(els.stage);
    ui.applyLocalizedUI();
    ui.applyFitClass();
  }

  function openLightbox({ hass, items, startIndex, initialUrl }) {
    ensureOverlay();
    state.hass = hass;
    state.items = items;
    state.index = startIndex;
    state.urlCache = new Map();
    state.sizeCache = new Map();
    state.pageHistory = [];
    state.currentUrl = initialUrl || null;
    state.currentUrl2 = null;
    if (initialUrl && items[startIndex]) {
      state.urlCache.set(
        items[startIndex].media_content_id,
        Promise.resolve(initialUrl)
      );
    }
    state.open = true;

    ui.applyLocalizedUI();
    ui.applyFitClass();
    scrollLock.lock();
    hostEl.style.display = "block";
    input.attachWindowListeners();
    historyGuard.pushOnOpen();

    syncConfig(hass, false);
    ui.bumpHud();
    if (state.viewMode === "scroll") {
      resetZoom(state, els);
      scrollCtrl.build(startIndex);
    } else {
      scrollCtrl.clear();
      goTo(startIndex);
    }
  }

  function closeLightbox({ fromPopState = false } = {}) {
    if (!state.open) {
      return;
    }
    state.open = false;
    state.renderToken += 1;
    state.pageHistory = [];
    state.scrubbing = false;
    scrollCtrl.clear();
    ui.stopSlideshow();
    ui.clearHudTimer();
    ui.closePopovers();

    if (document.fullscreenElement === hostEl && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    if (hostEl) {
      hostEl.style.display = "none";
    }
    if (els.scrubBubble) {
      els.scrubBubble.style.display = "none";
    }
    if (els.img1) {
      els.img1.removeAttribute("src");
    }
    if (els.img2) {
      els.img2.removeAttribute("src");
    }

    scrollLock.unlock();
    input.detachWindowListeners();
    historyGuard.cleanupOnClose(fromPopState);
  }

  window.addEventListener(
    "show-dialog",
    (ev) => {
      const detail = ev.detail;
      if (
        !detail ||
        detail.dialogTag !== "hui-dialog-web-browser-play-media" ||
        !detail.dialogParams ||
        typeof detail.dialogParams.sourceType !== "string" ||
        !detail.dialogParams.sourceType.startsWith("image/")
      ) {
        return;
      }

      const panel = findMediaBrowserPanel(ev);
      if (!panel) {
        return;
      }

      if (panel.hass) {
        state.hass = panel.hass;
        syncConfig(panel.hass, false);
      }

      const currentItem = panel._currentItem;
      const sourceUrl = detail.dialogParams.sourceUrl;

      if (state.lightboxScope === "disabled") {
        return;
      }
      if (
        state.lightboxScope === "zip_image_viewer" &&
        !isZipImageViewerContext(currentItem, sourceUrl)
      ) {
        return;
      }

      const { items, startIndex } = extractLightboxTarget(detail, currentItem);

      ev.stopImmediatePropagation();
      ev.preventDefault();

      openLightbox({
        hass: panel.hass,
        items,
        startIndex,
        initialUrl: sourceUrl,
      });
    },
    true
  );

  window.addEventListener("location-changed", () => {
    const hass = findGlobalHass(state.hass);
    if (hass) {
      syncConfig(hass, true);
    }
  });

  bootstrapBackendConfig(() => findGlobalHass(state.hass), syncConfig);
}

if (!window.__zipImageViewerLightboxInstalled) {
  window.__zipImageViewerLightboxInstalled = true;
  installLightbox();
}
