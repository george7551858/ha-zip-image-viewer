/**
 * Zoom & pan viewport math, background scroll lock, and browser back-navigation history guard.
 */

import { DOUBLE_TAP_ZOOM, MAX_ZOOM, MIN_ZOOM } from "./constants.js";

export function isScrollableStageMode(state) {
  if (state.viewMode === "scroll") {
    return true;
  }
  return (
    (state.fitMode === "fit_width" || state.fitMode === "original") &&
    state.zoom <= 1.001
  );
}

export function clampPan(state, els) {
  if (state.zoom <= 1.001) {
    state.panX = 0;
    state.panY = 0;
    return;
  }
  const vw = window.innerWidth || 1000;
  const vh = window.innerHeight || 800;
  const baseW = (els.img1 && els.img1.offsetWidth) || vw * 0.96;
  const baseH = (els.img1 && els.img1.offsetHeight) || vh * 0.88;
  const maxPanX = Math.max(vw * 0.25, (baseW * state.zoom - vw) / 2 + 48);
  const maxPanY = Math.max(vh * 0.25, (baseH * state.zoom - vh) / 2 + 48);
  state.panX = Math.max(-maxPanX, Math.min(maxPanX, state.panX));
  state.panY = Math.max(-maxPanY, Math.min(maxPanY, state.panY));
}

export function applyZoomTransform(state, els) {
  if (!els || !els.inner) {
    return;
  }
  const isScrollMode = state.viewMode === "scroll";
  const isZoomed = state.zoom > 1.001;
  if (isScrollMode) {
    els.inner.style.transform = "";
    els.stage.classList.remove("zoomed");
    if (els.overlay) {
      els.overlay.classList.toggle("scroll-zoomed", isZoomed);
      if (els.overlay.style && typeof els.overlay.style.setProperty === "function") {
        els.overlay.style.setProperty("--ziv-scroll-zoom", String(state.zoom));
      }
    }
  } else {
    if (els.overlay) {
      els.overlay.classList.remove("scroll-zoomed");
    }
    els.inner.style.transform = `translate3d(${state.panX}px, ${state.panY}px, 0) scale(${state.zoom})`;
    els.stage.classList.toggle("zoomed", isZoomed);
  }
  els.zoomLabel.textContent = `${Math.round(state.zoom * 100)}%`;
}

export function resetZoom(state, els) {
  state.zoom = 1;
  state.panX = 0;
  state.panY = 0;
  applyZoomTransform(state, els);
}

export function setZoom(state, els, nextZoom) {
  const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
  state.zoom = Math.round(clamped * 100) / 100;
  clampPan(state, els);
  applyZoomTransform(state, els);
}

export function toggleDoubleTapZoom(state, els, clientX, clientY) {
  if (state.zoom > 1.05) {
    resetZoom(state, els);
    return;
  }
  const vw = window.innerWidth || 1000;
  const vh = window.innerHeight || 800;
  const cx = vw / 2;
  const cy = vh / 2;
  const targetZoom = DOUBLE_TAP_ZOOM;
  state.zoom = targetZoom;
  if (typeof clientX === "number" && typeof clientY === "number") {
    state.panX = (cx - clientX) * (targetZoom - 1);
    state.panY = (cy - clientY) * (targetZoom - 1);
  } else {
    state.panX = 0;
    state.panY = 0;
  }
  clampPan(state, els);
  applyZoomTransform(state, els);
}

export function createScrollLock() {
  let savedStyles = null;

  return {
    lock() {
      if (savedStyles) {
        return;
      }
      const docEl = document && document.documentElement;
      const bodyEl = document && document.body;
      savedStyles = {
        docOverflow: docEl && docEl.style ? docEl.style.overflow || "" : "",
        docOverscroll: docEl && docEl.style ? docEl.style.overscrollBehavior || "" : "",
        bodyOverflow: bodyEl && bodyEl.style ? bodyEl.style.overflow || "" : "",
        bodyOverscroll: bodyEl && bodyEl.style ? bodyEl.style.overscrollBehavior || "" : "",
      };
      if (docEl && docEl.style) {
        docEl.style.overflow = "hidden";
        docEl.style.overscrollBehavior = "none";
      }
      if (bodyEl && bodyEl.style) {
        bodyEl.style.overflow = "hidden";
        bodyEl.style.overscrollBehavior = "none";
      }
    },

    unlock() {
      if (!savedStyles) {
        return;
      }
      const docEl = document && document.documentElement;
      const bodyEl = document && document.body;
      if (docEl && docEl.style) {
        docEl.style.overflow = savedStyles.docOverflow;
        docEl.style.overscrollBehavior = savedStyles.docOverscroll;
      }
      if (bodyEl && bodyEl.style) {
        bodyEl.style.overflow = savedStyles.bodyOverflow;
        bodyEl.style.overscrollBehavior = savedStyles.bodyOverscroll;
      }
      savedStyles = null;
    },
  };
}

export function createHistoryGuard(state, onPopClose) {
  function handlePopState(ev) {
    if (state.ignoringNextPopState) {
      state.ignoringNextPopState = false;
      if (typeof ev.stopImmediatePropagation === "function") {
        ev.stopImmediatePropagation();
      }
      if (typeof ev.preventDefault === "function") {
        ev.preventDefault();
      }
      window.removeEventListener("popstate", handlePopState, true);
      return;
    }
    if (!state.open) {
      return;
    }
    if (typeof ev.stopImmediatePropagation === "function") {
      ev.stopImmediatePropagation();
    }
    if (typeof ev.preventDefault === "function") {
      ev.preventDefault();
    }
    state.historyPushed = false;
    onPopClose();
  }

  return {
    pushOnOpen() {
      if (
        !state.historyPushed &&
        window.history &&
        typeof window.history.pushState === "function"
      ) {
        const currentHref =
          window.location && window.location.href ? window.location.href : "";
        window.history.pushState({ __zivLightbox: true }, "", currentHref);
        state.historyPushed = true;
        window.addEventListener("popstate", handlePopState, true);
      }
    },

    cleanupOnClose(fromPopState) {
      if (
        !fromPopState &&
        state.historyPushed &&
        window.history &&
        typeof window.history.back === "function"
      ) {
        state.historyPushed = false;
        state.ignoringNextPopState = true;
        setTimeout(() => {
          if (state.ignoringNextPopState) {
            state.ignoringNextPopState = false;
            window.removeEventListener("popstate", handlePopState, true);
          }
        }, 500);
        window.history.back();
      } else {
        state.historyPushed = false;
        window.removeEventListener("popstate", handlePopState, true);
      }
    },
  };
}
