/**
 * Lightbox UI state synchronization, HUD auto-hide timer, slideshow timer,
 * popovers (help & page jump), fullscreen, and image download helpers.
 */

import {
  FIT_MODES,
  HUD_HIDE_DELAY_MS,
  SLIDESHOW_INTERVAL_MS,
} from "./constants.js";
import { SHORTCUT_HELP_ROWS, translate } from "./i18n.js";

export function createUIController({
  state,
  getEls,
  getHostEl,
  onSlideshowTick,
}) {
  let hudTimer = null;
  let slideshowTimer = null;

  function t(key) {
    return translate(state.hass, key);
  }

  function clearHudTimer() {
    if (hudTimer) {
      clearTimeout(hudTimer);
      hudTimer = null;
    }
  }

  function setHudVisible(visible) {
    const els = getEls();
    state.hudVisible = visible;
    if (els.overlay) {
      els.overlay.classList.toggle("hud-hidden", !visible);
    }
  }

  function bumpHud() {
    if (!state.open) {
      return;
    }
    setHudVisible(true);
    clearHudTimer();
    if (!state.helpOpen && !state.jumpOpen && !state.scrubbing) {
      hudTimer = setTimeout(() => {
        if (state.open && !state.helpOpen && !state.jumpOpen && !state.scrubbing) {
          setHudVisible(false);
        }
      }, HUD_HIDE_DELAY_MS);
    }
  }

  function hideHudNow() {
    setHudVisible(false);
    clearHudTimer();
  }

  function updateNavButtons() {
    const els = getEls();
    if (!els.prevBtn || !els.nextBtn) {
      return;
    }
    const showNav = state.items.length > 1 && state.viewMode !== "scroll";
    els.prevBtn.style.display = showNav ? "flex" : "none";
    els.nextBtn.style.display = showNav ? "flex" : "none";

    const atStart = state.index <= 0;
    const atEnd = state.index + state.displayedCount >= state.items.length;

    els.prevBtn.disabled = state.rtl ? atEnd : atStart;
    els.nextBtn.disabled = state.rtl ? atStart : atEnd;
  }

  function updateCounterAndScrubber() {
    const els = getEls();
    if (!els.counter) {
      return;
    }
    const total = state.items.length;
    const startNum = state.index + 1;
    const endNum = Math.min(total, state.index + state.displayedCount);
    els.counter.textContent =
      state.displayedCount > 1 && endNum > startNum
        ? `${startNum}–${endNum} / ${total}`
        : `${startNum} / ${total}`;

    const item = state.items[state.index];
    const item2 = state.displayedCount > 1 ? state.items[state.index + 1] : null;
    els.title.textContent = item2
      ? `${item.title || ""}  •  ${item2.title || ""}`
      : (item && item.title) || "";

    els.scrubber.min = "1";
    els.scrubber.max = String(Math.max(1, total));
    els.scrubber.value = String(startNum);
    els.scrubberWrap.style.display = total > 1 ? "flex" : "none";
  }

  function applyFitClass() {
    const els = getEls();
    if (!els.overlay) {
      return;
    }
    for (const mode of FIT_MODES) {
      els.overlay.classList.remove(`fit-${mode}`);
    }
    els.overlay.classList.add(`fit-${state.fitMode}`);
    if (els.fitBtn) {
      els.fitBtn.textContent = t(`fit_${state.fitMode}`);
      els.fitBtn.title = t("fitTitle");
    }
  }

  function updateDirectionUI() {
    const els = getEls();
    if (!els.rtlBtn) {
      return;
    }
    els.rtlBtn.textContent = state.rtl ? t("rtl") : t("ltr");
    els.rtlBtn.title = state.rtl ? t("rtlTitle") : t("ltrTitle");
    els.rtlBtn.classList.toggle("active", state.rtl);
    els.inner.classList.toggle("rtl-spread", state.rtl);
    els.scrubber.dir = state.rtl ? "rtl" : "ltr";
    updateNavButtons();
  }

  function updateSpreadUI() {
    const els = getEls();
    if (!els.spreadBtn) {
      return;
    }
    const labelKey =
      state.viewMode === "spread"
        ? "twoPage"
        : state.viewMode === "scroll"
          ? "scrollMode"
          : "onePage";
    els.spreadBtn.textContent = t(labelKey);
    els.spreadBtn.title = t("spreadTitle");
    els.spreadBtn.classList.toggle("active", state.viewMode !== "single");
    if (els.overlay) {
      els.overlay.classList.toggle("mode-scroll", state.viewMode === "scroll");
    }
    updateNavButtons();
  }

  function updateSlideshowUI() {
    const els = getEls();
    if (!els.playBtn) {
      return;
    }
    els.playBtn.textContent = state.slideshow
      ? `⏸ ${t("slideshowStop")}`
      : `▶ ${t("slideshowStart")}`;
    els.playBtn.title = t("slideshowTitle");
    els.playBtn.classList.toggle("active", state.slideshow);
  }

  function renderHelpContent() {
    const els = getEls();
    if (!els.helpBody) {
      return;
    }
    els.helpHeading.textContent = t("helpHeading");
    els.helpBody.textContent = "";
    for (const [shortcutKey, descKey] of SHORTCUT_HELP_ROWS) {
      const row = document.createElement("div");
      row.className = "ziv-help-row";
      const kbd = document.createElement("kbd");
      kbd.textContent = shortcutKey;
      const span = document.createElement("span");
      span.textContent = t(descKey);
      row.append(kbd, span);
      els.helpBody.appendChild(row);
    }
  }

  function applyLocalizedUI() {
    const els = getEls();
    if (!els.overlay) {
      return;
    }
    updateDirectionUI();
    updateSpreadUI();
    updateSlideshowUI();
    if (els.fitBtn) {
      els.fitBtn.textContent = t(`fit_${state.fitMode}`);
      els.fitBtn.title = t("fitTitle");
    }

    const buttonLabels = [
      [els.closeBtn, "closeTitle", true],
      [els.prevBtn, "prevTitle", true],
      [els.nextBtn, "nextTitle", true],
      [els.downloadBtn, "downloadTitle", true],
      [els.fullscreenBtn, "fullscreenTitle", true],
      [els.helpBtn, "helpTitle", true],
      [els.zoomOutBtn, "zoomOutTitle", false],
      [els.zoomInBtn, "zoomInTitle", false],
      [els.zoomLabel, "zoomResetTitle", false],
    ];
    for (const [el, titleKey, setAria] of buttonLabels) {
      const label = t(titleKey);
      el.title = label;
      if (setAria) {
        el.setAttribute("aria-label", label);
      }
    }

    els.jumpLabel.textContent = t("jumpLabel");
    els.jumpSubmit.textContent = t("jumpButton");
    renderHelpContent();
  }

  function stopSlideshow() {
    state.slideshow = false;
    if (slideshowTimer) {
      clearInterval(slideshowTimer);
      slideshowTimer = null;
    }
    updateSlideshowUI();
  }

  function toggleSlideshow() {
    if (state.slideshow) {
      stopSlideshow();
      return;
    }
    if (state.items.length <= 1) {
      return;
    }
    state.slideshow = true;
    updateSlideshowUI();
    slideshowTimer = setInterval(() => {
      if (!state.open) {
        stopSlideshow();
        return;
      }
      onSlideshowTick();
    }, SLIDESHOW_INTERVAL_MS);
  }

  function toggleHelp(forceState) {
    const els = getEls();
    state.helpOpen = typeof forceState === "boolean" ? forceState : !state.helpOpen;
    if (state.helpOpen) {
      state.jumpOpen = false;
      els.jumpPopover.classList.remove("open");
    }
    els.helpPopover.classList.toggle("open", state.helpOpen);
    bumpHud();
  }

  function toggleJump(forceState) {
    const els = getEls();
    state.jumpOpen = typeof forceState === "boolean" ? forceState : !state.jumpOpen;
    if (state.jumpOpen) {
      state.helpOpen = false;
      els.helpPopover.classList.remove("open");
      els.jumpInput.max = String(state.items.length);
      els.jumpInput.value = String(state.index + 1);
      setTimeout(() => {
        els.jumpInput.focus();
        els.jumpInput.select();
      }, 20);
    }
    els.jumpPopover.classList.toggle("open", state.jumpOpen);
    bumpHud();
  }

  function closePopovers() {
    const els = getEls();
    state.helpOpen = false;
    state.jumpOpen = false;
    if (els.helpPopover) {
      els.helpPopover.classList.remove("open");
    }
    if (els.jumpPopover) {
      els.jumpPopover.classList.remove("open");
    }
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      const target = getHostEl() || document.documentElement;
      if (target && target.requestFullscreen) {
        target.requestFullscreen().catch(() => {});
      }
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  function triggerDownload(url, filename) {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename || "image";
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function downloadCurrentImage() {
    if (!state.currentUrl) {
      return;
    }
    const item1 = state.items[state.index];
    triggerDownload(state.currentUrl, item1 && item1.title);

    if (state.displayedCount > 1 && state.currentUrl2) {
      const url2 = state.currentUrl2;
      const item2 = state.items[state.index + 1];
      const name2 = (item2 && item2.title) || "image-2";
      setTimeout(() => {
        triggerDownload(url2, name2);
      }, 150);
    }
  }

  return {
    t,
    clearHudTimer,
    setHudVisible,
    bumpHud,
    hideHudNow,
    updateNavButtons,
    updateCounterAndScrubber,
    applyFitClass,
    updateDirectionUI,
    updateSpreadUI,
    updateSlideshowUI,
    renderHelpContent,
    applyLocalizedUI,
    stopSlideshow,
    toggleSlideshow,
    toggleHelp,
    toggleJump,
    closePopovers,
    toggleFullscreen,
    downloadCurrentImage,
  };
}
