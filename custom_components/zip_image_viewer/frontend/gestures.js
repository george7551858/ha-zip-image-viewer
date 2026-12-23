/**
 * Encapsulated input & gesture controller:
 * - Toolbar, scrubber, and popover DOM events
 * - Table-driven keyboard shortcuts
 * - Desktop mouse drag-to-pan, double-click zoom, wheel zoom, and tap zones
 * - Mobile touch gestures: 2-finger pinch zoom, 1-finger pan, swipe page turn, single/double tap
 */

import {
  CHROME_ELEMENT_IDS,
  SWIPE_THRESHOLD_PX,
  ZOOM_BUTTON_STEP,
  ZOOM_WHEEL_STEP,
} from "./constants.js";
import {
  applyZoomTransform,
  clampPan,
  isScrollableStageMode,
} from "./viewport.js";

function isChromeEvent(ev) {
  const path = typeof ev.composedPath === "function" ? ev.composedPath() : [ev.target];
  for (const node of path) {
    if (node && CHROME_ELEMENT_IDS.has(node.id)) {
      return true;
    }
  }
  return false;
}

export function createInputController({ state, getEls, ui, actions }) {
  const gesture = {
    singleTapTimer: null,
    touchStartX: 0,
    touchStartY: 0,
    touchTracking: false,
    touchPanning: false,
    touchPanOriginX: 0,
    touchPanOriginY: 0,
    touchMoved: false,
    pinchActive: false,
    pinchStartDist: 0,
    pinchStartZoom: 1,
    lastTapTime: 0,
    lastTapX: 0,
    lastTapY: 0,
    suppressClickUntil: 0,
    isDragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragOriginX: 0,
    dragOriginY: 0,
    didDragMove: false,
  };

  function clearSingleTapTimer() {
    if (gesture.singleTapTimer) {
      clearTimeout(gesture.singleTapTimer);
      gesture.singleTapTimer = null;
    }
  }

  function handleStageTap(clientX, clientY) {
    if (state.helpOpen) {
      ui.toggleHelp(false);
      return;
    }
    if (state.jumpOpen) {
      ui.toggleJump(false);
      return;
    }
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;

    // Top or bottom screen zones toggle toolbar visibility
    if (clientY < h * 0.22 || clientY > h * 0.78) {
      if (state.hudVisible) {
        ui.hideHudNow();
      } else {
        ui.bumpHud();
      }
      return;
    }

    if (state.zoom > 1.05) {
      return;
    }

    // In vertical scroll mode, center taps only hide HUD without turning pages
    if (state.viewMode === "scroll") {
      if (state.hudVisible) {
        ui.hideHudNow();
      }
      return;
    }

    // Left / right zones turn pages silently without popping up the toolbar
    if (clientX < w * 0.28) {
      actions.stepByVisualSide("left");
    } else if (clientX > w * 0.72) {
      actions.stepByVisualSide("right");
    } else if (state.hudVisible) {
      ui.hideHudNow();
    }
  }

  function handleMouseMove(ev) {
    if (!state.open) {
      return;
    }
    const els = getEls();
    if (gesture.isDragging && state.zoom > 1.001) {
      const dx = ev.clientX - gesture.dragStartX;
      const dy = ev.clientY - gesture.dragStartY;
      if (Math.hypot(dx, dy) > 4) {
        gesture.didDragMove = true;
      }
      state.panX = gesture.dragOriginX + dx;
      state.panY = gesture.dragOriginY + dy;
      clampPan(state, els);
      applyZoomTransform(state, els);
      return;
    }
    const isFineHover =
      typeof window.matchMedia !== "function" ||
      window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (isFineHover) {
      const h = window.innerHeight || 1;
      if (ev.clientY < h * 0.22 || ev.clientY > h * 0.78) {
        ui.bumpHud();
      }
    }
  }

  function handleMouseUp() {
    gesture.isDragging = false;
    const els = getEls();
    if (els.stage) {
      els.stage.classList.remove("dragging");
    }
  }

  const keyHandlers = {
    Escape: () => {
      if (state.helpOpen) {
        ui.toggleHelp(false);
      } else if (state.jumpOpen) {
        ui.toggleJump(false);
      } else {
        actions.closeLightbox();
      }
    },
    ArrowLeft: () => actions.stepByVisualSide("left"),
    ArrowRight: () => actions.stepByVisualSide("right"),
    " ": () => {
      if (state.viewMode === "scroll") {
        actions.scrollPageDown();
      } else {
        actions.stepLogical(1);
      }
    },
    Home: () => actions.jumpToIndex(0),
    End: () => actions.jumpToIndex(state.items.length - 1),
    r: () => actions.toggleReadingDirection(),
    R: () => actions.toggleReadingDirection(),
    d: () => actions.toggleSpreadMode(),
    D: () => actions.toggleSpreadMode(),
    w: () => actions.cycleFitMode(),
    W: () => actions.cycleFitMode(),
    "+": () => actions.zoomBy(ZOOM_BUTTON_STEP, true),
    "=": () => actions.zoomBy(ZOOM_BUTTON_STEP, true),
    "-": () => actions.zoomBy(-ZOOM_BUTTON_STEP, true),
    _: () => actions.zoomBy(-ZOOM_BUTTON_STEP, true),
    "0": () => actions.resetZoomAndBump(),
    f: () => {
      ui.toggleFullscreen();
      ui.bumpHud();
    },
    F: () => {
      ui.toggleFullscreen();
      ui.bumpHud();
    },
    p: () => {
      ui.toggleSlideshow();
      ui.bumpHud();
    },
    P: () => {
      ui.toggleSlideshow();
      ui.bumpHud();
    },
    g: () => ui.toggleJump(),
    G: () => ui.toggleJump(),
    "?": () => ui.toggleHelp(),
  };

  function handleKeyDown(ev) {
    if (!state.open) {
      return;
    }
    const target = ev.composedPath ? ev.composedPath()[0] : ev.target;
    const isInput =
      target && target.tagName && target.tagName.toLowerCase() === "input";
    if (isInput) {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        ui.toggleJump(false);
      }
      return;
    }

    const handler =
      keyHandlers[ev.key] ||
      (ev.key === "/" && ev.shiftKey ? keyHandlers["?"] : null);
    if (handler) {
      ev.preventDefault();
      ev.stopPropagation();
      handler();
    }
  }

  function bindControlButtons(els) {
    const onButton = (el, fn) => {
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        fn();
      });
    };

    onButton(els.closeBtn, () => actions.closeLightbox());
    onButton(els.counter, () => ui.toggleJump());
    onButton(els.rtlBtn, () => actions.toggleReadingDirection());
    onButton(els.spreadBtn, () => actions.toggleSpreadMode());
    onButton(els.fitBtn, () => actions.cycleFitMode());
    onButton(els.playBtn, () => {
      ui.toggleSlideshow();
      ui.bumpHud();
    });
    onButton(els.downloadBtn, () => {
      ui.downloadCurrentImage();
      ui.bumpHud();
    });
    onButton(els.fullscreenBtn, () => {
      ui.toggleFullscreen();
      ui.bumpHud();
    });
    onButton(els.helpBtn, () => ui.toggleHelp());
    onButton(els.prevBtn, () => {
      actions.stepByVisualSide("left");
      ui.bumpHud();
    });
    onButton(els.nextBtn, () => {
      actions.stepByVisualSide("right");
      ui.bumpHud();
    });
    onButton(els.zoomOutBtn, () => actions.zoomBy(-ZOOM_BUTTON_STEP, true));
    onButton(els.zoomInBtn, () => actions.zoomBy(ZOOM_BUTTON_STEP, true));
    onButton(els.zoomLabel, () => actions.resetZoomAndBump());

    els.jumpForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const num = parseInt(els.jumpInput.value, 10);
      if (Number.isFinite(num) && num >= 1 && num <= state.items.length) {
        ui.toggleJump(false);
        actions.jumpToIndex(num - 1);
      }
    });

    els.scrubber.addEventListener("input", () => {
      state.scrubbing = true;
      const val = parseInt(els.scrubber.value, 10);
      const item = state.items[val - 1];
      els.scrubBubble.textContent = `${val} / ${state.items.length}${
        item && item.title ? ` — ${item.title}` : ""
      }`;
      els.scrubBubble.style.display = "block";
      ui.bumpHud();
    });

    els.scrubber.addEventListener("change", () => {
      state.scrubbing = false;
      els.scrubBubble.style.display = "none";
      const val = parseInt(els.scrubber.value, 10);
      if (Number.isFinite(val) && val >= 1 && val <= state.items.length) {
        actions.jumpToIndex(val - 1);
      }
      ui.bumpHud();
    });
  }

  function bindMouseStageEvents(els) {
    els.stage.addEventListener("mousedown", (ev) => {
      if (ev.button !== 0 || state.viewMode === "scroll" || state.zoom <= 1.001) {
        return;
      }
      gesture.isDragging = true;
      gesture.didDragMove = false;
      gesture.dragStartX = ev.clientX;
      gesture.dragStartY = ev.clientY;
      gesture.dragOriginX = state.panX;
      gesture.dragOriginY = state.panY;
      els.stage.classList.add("dragging");
      ev.preventDefault();
    });

    els.stage.addEventListener("dblclick", (ev) => {
      if (Date.now() < gesture.suppressClickUntil) {
        return;
      }
      ev.stopPropagation();
      actions.toggleDoubleTapZoom(ev.clientX, ev.clientY);
    });

    els.stage.addEventListener("click", (ev) => {
      if (Date.now() < gesture.suppressClickUntil) {
        return;
      }
      if (gesture.didDragMove) {
        gesture.didDragMove = false;
        return;
      }
      handleStageTap(ev.clientX, ev.clientY);
    });

    els.stage.addEventListener(
      "wheel",
      (ev) => {
        if (!state.open) {
          return;
        }
        const scrollable =
          (state.viewMode === "scroll" ||
            state.fitMode === "fit_width" ||
            state.fitMode === "original") &&
          !ev.ctrlKey &&
          !ev.metaKey;
        if (scrollable) {
          return;
        }
        ev.preventDefault();
        const factor = ev.deltaY < 0 ? ZOOM_WHEEL_STEP : -ZOOM_WHEEL_STEP;
        actions.zoomBy(factor, false);
      },
      { passive: false }
    );
  }

  function bindTouchOverlayEvents(els) {
    els.overlay.addEventListener(
      "touchstart",
      (ev) => {
        if (isChromeEvent(ev)) {
          return;
        }
        if (ev.touches.length === 2) {
          clearSingleTapTimer();
          gesture.pinchActive = true;
          gesture.touchTracking = false;
          gesture.touchPanning = false;
          gesture.pinchStartDist = Math.hypot(
            ev.touches[1].clientX - ev.touches[0].clientX,
            ev.touches[1].clientY - ev.touches[0].clientY
          );
          gesture.pinchStartZoom = state.zoom;
          return;
        }
        if (ev.touches.length !== 1) {
          gesture.touchTracking = false;
          gesture.touchPanning = false;
          return;
        }
        gesture.pinchActive = false;
        gesture.touchTracking = true;
        gesture.touchMoved = false;
        gesture.touchStartX = ev.touches[0].clientX;
        gesture.touchStartY = ev.touches[0].clientY;
        if (state.viewMode !== "scroll" && state.zoom > 1.001) {
          gesture.touchPanning = true;
          gesture.touchPanOriginX = state.panX;
          gesture.touchPanOriginY = state.panY;
        } else {
          gesture.touchPanning = false;
        }
      },
      { passive: true }
    );

    els.overlay.addEventListener(
      "touchmove",
      (ev) => {
        if (isChromeEvent(ev)) {
          return;
        }
        if (gesture.pinchActive && ev.touches.length === 2) {
          ev.preventDefault();
          const dist = Math.hypot(
            ev.touches[1].clientX - ev.touches[0].clientX,
            ev.touches[1].clientY - ev.touches[0].clientY
          );
          if (gesture.pinchStartDist > 0) {
            actions.setZoomLevel(
              gesture.pinchStartZoom * (dist / gesture.pinchStartDist)
            );
          }
          return;
        }
        if (gesture.touchPanning && ev.touches.length === 1 && state.zoom > 1.001) {
          ev.preventDefault();
          const dx = ev.touches[0].clientX - gesture.touchStartX;
          const dy = ev.touches[0].clientY - gesture.touchStartY;
          if (Math.hypot(dx, dy) > 5) {
            gesture.touchMoved = true;
          }
          state.panX = gesture.touchPanOriginX + dx;
          state.panY = gesture.touchPanOriginY + dy;
          clampPan(state, els);
          applyZoomTransform(state, els);
          return;
        }
        if (gesture.touchTracking && ev.touches.length === 1) {
          const dx = ev.touches[0].clientX - gesture.touchStartX;
          const dy = ev.touches[0].clientY - gesture.touchStartY;
          if (Math.hypot(dx, dy) > 10) {
            gesture.touchMoved = true;
          }
          if (!isScrollableStageMode(state)) {
            ev.preventDefault();
          }
        }
      },
      { passive: false }
    );

    els.overlay.addEventListener(
      "touchend",
      (ev) => {
        if (isChromeEvent(ev)) {
          return;
        }
        if (gesture.pinchActive) {
          if (ev.touches && ev.touches.length < 2) {
            gesture.pinchActive = false;
            gesture.suppressClickUntil = Date.now() + 450;
          }
          return;
        }
        if (!gesture.touchTracking || ev.changedTouches.length !== 1) {
          gesture.touchTracking = false;
          gesture.touchPanning = false;
          return;
        }
        gesture.touchTracking = false;
        const wasPanning = gesture.touchPanning;
        gesture.touchPanning = false;
        gesture.suppressClickUntil = Date.now() + 450;

        const endX = ev.changedTouches[0].clientX;
        const endY = ev.changedTouches[0].clientY;
        const dx = endX - gesture.touchStartX;
        const dy = endY - gesture.touchStartY;

        if (wasPanning && gesture.touchMoved) {
          return;
        }

        // Horizontal swipe turns page silently (no HUD popup), disabled in vertical scroll mode
        if (
          state.viewMode !== "scroll" &&
          state.zoom <= 1.05 &&
          Math.abs(dx) >= SWIPE_THRESHOLD_PX &&
          Math.abs(dx) > Math.abs(dy) * 1.25
        ) {
          clearSingleTapTimer();
          gesture.lastTapTime = 0;
          actions.stepByVisualSide(dx < 0 ? "right" : "left");
          return;
        }

        // Single vs double tap detection
        if (Math.abs(dx) < 12 && Math.abs(dy) < 12 && !gesture.touchMoved) {
          const now = Date.now();
          if (
            now - gesture.lastTapTime < 300 &&
            Math.hypot(endX - gesture.lastTapX, endY - gesture.lastTapY) < 40
          ) {
            clearSingleTapTimer();
            gesture.lastTapTime = 0;
            actions.toggleDoubleTapZoom(endX, endY);
          } else {
            gesture.lastTapTime = now;
            gesture.lastTapX = endX;
            gesture.lastTapY = endY;
            clearSingleTapTimer();
            gesture.singleTapTimer = setTimeout(() => {
              gesture.singleTapTimer = null;
              if (state.open) {
                handleStageTap(endX, endY);
              }
            }, 240);
          }
        }
      },
      { passive: true }
    );

    els.overlay.addEventListener(
      "touchcancel",
      () => {
        gesture.touchTracking = false;
        gesture.touchPanning = false;
        gesture.pinchActive = false;
      },
      { passive: true }
    );
  }

  return {
    bindOverlayEvents(els) {
      bindControlButtons(els);
      bindMouseStageEvents(els);
      bindTouchOverlayEvents(els);
    },

    attachWindowListeners() {
      window.addEventListener("keydown", handleKeyDown, true);
      window.addEventListener("mousemove", handleMouseMove, true);
      window.addEventListener("mouseup", handleMouseUp, true);
    },

    detachWindowListeners() {
      clearSingleTapTimer();
      gesture.isDragging = false;
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("mousemove", handleMouseMove, true);
      window.removeEventListener("mouseup", handleMouseUp, true);
    },
  };
}
