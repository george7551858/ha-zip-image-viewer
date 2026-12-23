/**
 * Vertical continuous scroll (webtoon) mode controller:
 * - Renders lightweight page slots inside #ziv-scroll-list
 * - Lazy-loads images via IntersectionObserver + sliding preload window
 * - Tracks the active visible page on scroll and keeps counter/scrubber/download URL in sync
 */

import { loadImageMeta, resolveItemUrl } from "./media.js";

export function createScrollController({ state, getEls, ui }) {
  let observer = null;
  let itemNodes = [];
  let loadedSet = new Set();
  let loadingSet = new Set();
  let buildToken = 0;
  let scrollRaf = null;
  let programmaticScrollUntil = 0;

  function disconnectObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
  }

  function clear() {
    buildToken += 1;
    disconnectObserver();
    if (scrollRaf && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(scrollRaf);
    }
    scrollRaf = null;
    loadedSet.clear();
    loadingSet.clear();
    itemNodes = [];
    const els = getEls();
    if (els.scrollList) {
      els.scrollList.textContent = "";
    }
  }

  async function loadPage(idx, token) {
    if (
      token !== buildToken ||
      !state.open ||
      state.viewMode !== "scroll" ||
      idx < 0 ||
      idx >= itemNodes.length ||
      loadedSet.has(idx) ||
      loadingSet.has(idx)
    ) {
      return;
    }
    loadingSet.add(idx);
    const item = state.items[idx];
    const node = itemNodes[idx];
    const img = node && node._img;
    const placeholder = node && node._placeholder;

    try {
      const url = await resolveItemUrl(state, item);
      if (token !== buildToken || !state.open || state.viewMode !== "scroll") {
        return;
      }
      if (!url) {
        throw new Error("no_url");
      }
      item.__resolvedUrl = url;
      const meta = await loadImageMeta(state, url);
      if (token !== buildToken || !state.open || state.viewMode !== "scroll") {
        return;
      }
      if (img) {
        img.src = meta.url;
        img.alt = (item && item.title) || "";
      }
      if (node) {
        node.classList.add("loaded");
        node.classList.remove("error");
      }
      loadedSet.add(idx);
      if (idx === state.index) {
        state.currentUrl = meta.url;
      }
    } catch {
      if (token === buildToken && node) {
        node.classList.add("error");
        if (placeholder) {
          placeholder.textContent = `${idx + 1} — ${ui.t("loadError")}`;
        }
      }
    } finally {
      loadingSet.delete(idx);
    }
  }

  function loadWindowAround(centerIdx, token = buildToken) {
    const ahead = Math.max(3, state.preloadPages + 1);
    const start = Math.max(0, centerIdx - 1);
    const end = Math.min(state.items.length - 1, centerIdx + ahead);
    loadPage(centerIdx, token);
    for (let i = centerIdx + 1; i <= end; i += 1) {
      loadPage(i, token);
    }
    for (let i = centerIdx - 1; i >= start; i -= 1) {
      loadPage(i, token);
    }
  }

  function updateCurrentUrlForIndex(idx) {
    const item = state.items[idx];
    if (item && item.__resolvedUrl) {
      state.currentUrl = item.__resolvedUrl;
    } else if (item && state.urlCache.has(item.media_content_id)) {
      Promise.resolve(state.urlCache.get(item.media_content_id))
        .then((url) => {
          if (url && state.index === idx) {
            state.currentUrl = url;
          }
        })
        .catch(() => {});
    }
  }

  function scrollToIndex(idx, { smooth = false } = {}) {
    if (idx < 0 || idx >= itemNodes.length) {
      return;
    }
    state.index = idx;
    state.displayedCount = 1;
    state.currentUrl2 = null;
    updateCurrentUrlForIndex(idx);
    ui.updateCounterAndScrubber();
    loadWindowAround(idx);

    const els = getEls();
    const targetNode = itemNodes[idx];
    programmaticScrollUntil = Date.now() + (smooth ? 550 : 250);
    if (targetNode && els.stage) {
      if (typeof els.stage.scrollTo === "function" && typeof targetNode.offsetTop === "number") {
        els.stage.scrollTo({
          top: Math.max(0, targetNode.offsetTop - 58),
          behavior: smooth ? "smooth" : "instant",
        });
      } else if (typeof targetNode.scrollIntoView === "function") {
        targetNode.scrollIntoView({
          block: "start",
          behavior: smooth ? "smooth" : "auto",
        });
      } else if (typeof targetNode.offsetTop === "number") {
        els.stage.scrollTop = Math.max(0, targetNode.offsetTop - 58);
      }
    }
  }

  function scrollByViewport(direction = 1) {
    const els = getEls();
    if (!els.stage) {
      return;
    }
    const vh = els.stage.clientHeight || window.innerHeight || 800;
    const delta = Math.round(vh * 0.85) * (direction >= 0 ? 1 : -1);
    if (typeof els.stage.scrollBy === "function") {
      els.stage.scrollBy({ top: delta, behavior: "smooth" });
    } else {
      els.stage.scrollTop = Math.max(0, (els.stage.scrollTop || 0) + delta);
    }
  }

  function detectVisibleIndex() {
    const els = getEls();
    if (!els.stage || itemNodes.length === 0) {
      return state.index;
    }
    const stageTop = els.stage.scrollTop || 0;
    const stageH = els.stage.clientHeight || window.innerHeight || 800;
    const probeY = stageTop + stageH * 0.35;

    let bestIdx = state.index;
    let bestDist = Infinity;
    for (let i = 0; i < itemNodes.length; i += 1) {
      const node = itemNodes[i];
      const top = node.offsetTop || 0;
      const height = node.offsetHeight || 0;
      if (probeY >= top && probeY <= top + height) {
        return i;
      }
      const center = top + height / 2;
      const dist = Math.abs(center - probeY);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function handleStageScroll() {
    if (!state.open || state.viewMode !== "scroll" || state.scrubbing) {
      return;
    }
    if (Date.now() < programmaticScrollUntil) {
      return;
    }
    const run = () => {
      scrollRaf = null;
      if (!state.open || state.viewMode !== "scroll" || state.scrubbing) {
        return;
      }
      const nextIdx = detectVisibleIndex();
      if (nextIdx !== state.index) {
        state.index = nextIdx;
        state.displayedCount = 1;
        updateCurrentUrlForIndex(nextIdx);
        ui.updateCounterAndScrubber();
      }
      loadWindowAround(nextIdx);
    };
    if (typeof requestAnimationFrame === "function") {
      if (!scrollRaf) {
        scrollRaf = requestAnimationFrame(run);
      }
    } else {
      run();
    }
  }

  function build(startIndex = 0) {
    clear();
    const els = getEls();
    if (!els.scrollList) {
      return;
    }
    const token = buildToken;
    state.displayedCount = 1;
    els.spinner.style.display = "none";
    els.errorBanner.style.display = "none";

    for (let i = 0; i < state.items.length; i += 1) {
      const wrap = document.createElement("div");
      wrap.className = "ziv-scroll-item";
      wrap.setAttribute("data-index", String(i));

      const img = document.createElement("img");
      img.className = "ziv-scroll-img";
      img.setAttribute("draggable", "false");

      const placeholder = document.createElement("div");
      placeholder.className = "ziv-scroll-placeholder";
      placeholder.textContent = String(i + 1);

      wrap._img = img;
      wrap._placeholder = placeholder;
      wrap.append(img, placeholder);
      els.scrollList.appendChild(wrap);
      itemNodes.push(wrap);
    }

    if (typeof IntersectionObserver === "function" && els.stage) {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) {
              continue;
            }
            const idx = parseInt(
              entry.target.getAttribute("data-index") || "-1",
              10
            );
            if (idx >= 0) {
              loadPage(idx, token);
            }
          }
        },
        { root: els.stage, rootMargin: "900px 0px" }
      );
      for (const node of itemNodes) {
        observer.observe(node);
      }
    }

    scrollToIndex(Math.max(0, Math.min(startIndex, state.items.length - 1)));
  }

  function bindStageScroll(stageEl) {
    if (stageEl) {
      stageEl.addEventListener("scroll", handleStageScroll, { passive: true });
    }
  }

  return {
    build,
    clear,
    scrollToIndex,
    scrollByViewport,
    bindStageScroll,
  };
}
