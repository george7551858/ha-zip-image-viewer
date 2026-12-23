/**
 * Automated behavioral tests for custom_components/zip_image_viewer/frontend/media-lightbox.js
 * Runs via Node's built-in test runner: `node --test tests/frontend/lightbox.test.mjs`
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LIGHTBOX_PATH = path.resolve(
  __dirname,
  "../../custom_components/zip_image_viewer/frontend/media-lightbox.js"
);

class FakeClassList {
  constructor() {
    this._set = new Set();
  }
  add(...names) {
    names.forEach((n) => this._set.add(n));
  }
  remove(...names) {
    names.forEach((n) => this._set.delete(n));
  }
  toggle(name, force) {
    const shouldAdd = typeof force === "boolean" ? force : !this._set.has(name);
    if (shouldAdd) this._set.add(name);
    else this._set.delete(name);
    return shouldAdd;
  }
  contains(name) {
    return this._set.has(name);
  }
}

class FakeElement {
  constructor(tagName = "div", id = "") {
    this.tagName = tagName.toUpperCase();
    this.id = id;
    this.style = {};
    this.classList = new FakeClassList();
    this.attributes = new Map();
    this.listeners = new Map();
    this.children = [];
    this.textContent = "";
    this.value = "";
    this.dir = "ltr";
    this._innerHTML = "";
    this._elementsById = new Map();
  }
  set cssText(val) {
    this.style.cssText = val;
  }
  set innerHTML(html) {
    this._innerHTML = html;
    this._elementsById.clear();
    const idRe = /<([a-z0-9-]+)[^>]*\sid="([^"]+)"/gi;
    let match;
    while ((match = idRe.exec(html)) !== null) {
      const el = new FakeElement(match[1], match[2]);
      this._elementsById.set(`#${match[2]}`, el);
    }
  }
  get innerHTML() {
    return this._innerHTML;
  }
  attachShadow() {
    this.shadowRoot = new FakeElement("shadow-root");
    return this.shadowRoot;
  }
  querySelector(sel) {
    return this._elementsById.get(sel) || null;
  }
  appendChild(child) {
    this.children.push(child);
    return child;
  }
  append(...nodes) {
    this.children.push(...nodes);
  }
  removeChild(child) {
    this.children = this.children.filter((c) => c !== child);
  }
  setAttribute(k, v) {
    this.attributes.set(k, String(v));
  }
  getAttribute(k) {
    return this.attributes.has(k) ? this.attributes.get(k) : null;
  }
  scrollTo(opts) {
    if (opts && typeof opts.top === "number") this.scrollTop = opts.top;
  }
  scrollBy(opts) {
    if (opts && typeof opts.top === "number") {
      this.scrollTop = (this.scrollTop || 0) + opts.top;
    }
  }
  removeAttribute(k) {
    this.attributes.delete(k);
    if (k === "src") this.src = "";
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    const arr = this.listeners.get(type);
    if (!arr.includes(fn)) arr.push(fn);
  }
  removeEventListener(type, fn) {
    if (!this.listeners.has(type)) return;
    this.listeners.set(
      type,
      this.listeners.get(type).filter((f) => f !== fn)
    );
  }
  dispatch(type, ev = {}) {
    const list = this.listeners.get(type) || [];
    for (const fn of [...list]) {
      fn({
        type,
        target: this,
        preventDefault() {},
        stopPropagation() {},
        stopImmediatePropagation() {},
        ...ev,
      });
    }
  }
  focus() {}
  select() {}
  click() {
    this.dispatch("click");
  }
}

function loadLightboxBundle(entryPath) {
  const visited = new Set();
  const chunks = [];
  const importRe = /^import\s+\{[\s\S]*?\}\s+from\s+["'](\.\/[^"']+)["'];?\s*$/gm;

  function visit(filePath) {
    const resolved = path.resolve(filePath);
    if (visited.has(resolved)) {
      return;
    }
    visited.add(resolved);
    const raw = fs.readFileSync(resolved, "utf8");
    const deps = [];
    const stripped = raw
      .replace(importRe, (_match, relPath) => {
        deps.push(path.resolve(path.dirname(resolved), relPath));
        return "";
      })
      .replace(/^export\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b|class\b)/gm, "");

    for (const dep of deps) {
      visit(dep);
    }
    chunks.push(`// --- ${path.basename(resolved)} ---\n${stripped}`);
  }

  visit(entryPath);
  return chunks.join("\n\n");
}

function createSandbox({ imageSizes = {}, initialStorage = {} } = {}) {
  const storage = new Map(Object.entries(initialStorage));
  const winListeners = new Map();
  const body = new FakeElement("body");

  class FakeImage {
    set src(url) {
      this._src = url;
      const dims = imageSizes[url] || { width: 800, height: 1200 };
      this.naturalWidth = dims.width;
      this.naturalHeight = dims.height;
      queueMicrotask(() => {
        if (url.includes("broken")) {
          if (this.onerror) this.onerror(new Error("broken"));
        } else if (this.onload) {
          this.onload();
        }
      });
    }
    get src() {
      return this._src;
    }
  }

  const historyStack = [{ url: "http://homeassistant.local:8123/media-browser" }];
  let historyBackCalls = 0;

  const windowObj = {
    location: {
      origin: "http://homeassistant.local:8123",
      href: "http://homeassistant.local:8123/media-browser",
    },
    history: {
      pushState(stateObj, _title, url) {
        historyStack.push({ state: stateObj, url });
      },
      back() {
        historyBackCalls += 1;
        if (historyStack.length > 1) {
          historyStack.pop();
        }
        queueMicrotask(() => {
          windowObj.dispatchWindowEvent("popstate", {
            state: historyStack[historyStack.length - 1]?.state || null,
            preventDefault() {},
            stopImmediatePropagation() {},
          });
        });
      },
    },
    innerWidth: 1280,
    innerHeight: 800,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
    },
    navigator: { language: "en-US" },
    document: {
      documentElement: { lang: "en", style: {} },
      body,
      fullscreenElement: null,
      createElement: (tag) => new FakeElement(tag),
      exitFullscreen: () => Promise.resolve(),
    },
    Image: FakeImage,
    URL,
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      const arr = winListeners.get(type);
      if (!arr.includes(fn)) arr.push(fn);
    },
    removeEventListener(type, fn) {
      if (!winListeners.has(type)) return;
      winListeners.set(
        type,
        winListeners.get(type).filter((f) => f !== fn)
      );
    },
    dispatchWindowEvent(type, eventObj) {
      const list = winListeners.get(type) || [];
      for (const fn of [...list]) {
        fn(eventObj);
      }
    },
  };
  windowObj.window = windowObj;
  windowObj.document.defaultView = windowObj;

  const code = loadLightboxBundle(LIGHTBOX_PATH);
  const ctx = vm.createContext({
    window: windowObj,
    document: windowObj.document,
    localStorage: windowObj.localStorage,
    navigator: windowObj.navigator,
    Image: FakeImage,
    URL,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Promise,
    Map,
    Set,
    Math,
    Number,
    String,
    Array,
    Date,
    parseInt,
    decodeURIComponent,
  });
  vm.runInContext(code, ctx, { filename: LIGHTBOX_PATH });
  return {
    windowObj,
    body,
    storage,
    historyStack,
    getHistoryBackCalls: () => historyBackCalls,
  };
}

async function flushAsync() {
  for (let i = 0; i < 8; i += 1) {
    await new Promise((r) => setImmediate(r));
  }
}

test("intercepts show-dialog, matches CJK+[bracket] URL, syncs WS config, and renders zh-Hant UI", async () => {
  const { windowObj, body } = createSandbox({
    imageSizes: {
      "/api/zip_image_viewer/item/gg2/漫畫 [特別篇]/01.png": { width: 800, height: 1200 },
      "/api/zip_image_viewer/item/gg2/漫畫 [特別篇]/02.png": { width: 800, height: 1200 },
      "/api/zip_image_viewer/item/gg2/漫畫 [特別篇]/03_wide.png": { width: 1800, height: 1200 },
    },
  });

  const panel = {
    tagName: "HA-PANEL-MEDIA-BROWSER",
    hass: {
      locale: { language: "zh-TW" },
      async callWS(msg) {
        if (msg.type === "zip_image_viewer/get_config") {
          return {
            default_reading_direction: "rtl",
            default_fit_mode: "fit_width",
            preload_pages: 1,
          };
        }
        if (msg.type === "media_source/resolve_media") {
          const rel = msg.media_content_id.replace("media-source://zip_image_viewer/", "");
          return { url: `/api/zip_image_viewer/item/${rel}` };
        }
        return null;
      },
    },
    _currentItem: {
      children: [
        {
          media_content_id: "media-source://zip_image_viewer/gg2/漫畫 [特別篇]/01.png",
          title: "01.png",
          media_class: "image",
          media_content_type: "image/png",
          can_play: true,
        },
        {
          media_content_id: "media-source://zip_image_viewer/gg2/漫畫 [特別篇]/02.png",
          title: "02.png",
          media_class: "image",
          media_content_type: "image/png",
          can_play: true,
        },
        {
          media_content_id: "media-source://zip_image_viewer/gg2/漫畫 [特別篇]/03_wide.png",
          title: "03_wide.png",
          media_class: "image",
          media_content_type: "image/png",
          can_play: true,
        },
      ],
    },
  };

  let prevented = false;
  windowObj.dispatchWindowEvent("show-dialog", {
    detail: {
      dialogTag: "hui-dialog-web-browser-play-media",
      dialogParams: {
        sourceType: "image/png",
        title: "02.png",
        sourceUrl:
          "/api/zip_image_viewer/item/gg2/%E6%BC%AB%E7%95%AB%20%5B%E7%89%B9%E5%88%A5%E7%AF%87%5D/02.png?authSig=xyz",
      },
    },
    composedPath: () => [panel],
    preventDefault() {
      prevented = true;
    },
    stopImmediatePropagation() {},
  });

  await flushAsync();
  assert.equal(prevented, true);

  const host = body.children[0];
  assert.equal(host.id, "ziv-lightbox-host");
  assert.equal(host.style.display, "block");
  const sr = host.shadowRoot;

  // Matched index 1 ("02.png") from percent-encoded CJK + bracket URL
  assert.equal(sr.querySelector("#ziv-counter").textContent, "2 / 3");
  // Brand corner icon badge present so user knows Zip Image Viewer replaced native viewer
  assert.ok(sr.querySelector("#ziv-brand-icon"));
  assert.ok(sr.innerHTML.includes('title="Zip Image Viewer"'));
  // Applied zh-Hant translation + RTL + fit_width from backend WS config
  assert.equal(sr.querySelector("#ziv-rtl").textContent, "右→左");
  assert.equal(sr.querySelector("#ziv-fit").textContent, "適寬");
  assert.equal(sr.querySelector("#ziv-overlay").classList.contains("fit-fit_width"), true);

  // In RTL mode, ArrowLeft advances to next page (page 3), ArrowRight goes back (page 2 -> 1)
  const keyEvent = (key) => ({
    key,
    target: host,
    composedPath: () => [host],
    preventDefault() {},
    stopPropagation() {},
  });

  windowObj.dispatchWindowEvent("keydown", keyEvent("ArrowLeft"));
  await flushAsync();
  assert.equal(sr.querySelector("#ziv-counter").textContent, "3 / 3");

  // Jump back to page 1 via key Home, then enable 2P spread ("D"):
  // Page 1 (portrait) + Page 2 (portrait) pair together as "1–2 / 3"!
  windowObj.dispatchWindowEvent("keydown", keyEvent("Home"));
  await flushAsync();
  assert.equal(sr.querySelector("#ziv-counter").textContent, "1 / 3");

  windowObj.dispatchWindowEvent("keydown", keyEvent("d"));
  await flushAsync();
  assert.equal(sr.querySelector("#ziv-counter").textContent, "1–2 / 3");
  assert.equal(sr.querySelector("#ziv-inner").classList.contains("is-spread"), true);

  // Advance in RTL (ArrowLeft): Page 3 is landscape (1800x1200) -> displayed solo ("3 / 3")!
  windowObj.dispatchWindowEvent("keydown", keyEvent("ArrowLeft"));
  await flushAsync();
  assert.equal(sr.querySelector("#ziv-counter").textContent, "3 / 3");
  assert.equal(sr.querySelector("#ziv-inner").classList.contains("is-spread"), false);

  // Zoom in (+), verify >100%, reset (0), close (Escape)
  windowObj.dispatchWindowEvent("keydown", keyEvent("+"));
  assert.equal(sr.querySelector("#ziv-zoom-label").textContent, "135%");
  windowObj.dispatchWindowEvent("keydown", keyEvent("0"));
  assert.equal(sr.querySelector("#ziv-zoom-label").textContent, "100%");

  windowObj.dispatchWindowEvent("keydown", keyEvent("Escape"));
  assert.equal(host.style.display, "none");
});

test("supports all 8 languages, fit cycling, jump popover, scrubber, help modal, slideshow, and touch gestures", async () => {
  const expectedRtlLabels = [
    ["en-US", "← RTL"],
    ["zh-Hant", "右→左"],
    ["zh-CN", "右→左"],
    ["ja-JP", "←右から左"],
    ["ko-KR", "←우→좌"],
    ["de-DE", "←R→L"],
    ["fr-FR", "←D→G"],
    ["es-ES", "←D→I"],
    ["it-IT", "← RTL"], // fallback to English
  ];

  const { windowObj, body } = createSandbox({
    initialStorage: { zip_image_viewer_lightbox_rtl: "true" },
  });

  const makePanel = (lang) => ({
    tagName: "HA-PANEL-MEDIA-BROWSER",
    hass: {
      language: lang,
      async callWS(msg) {
        if (msg.type === "media_source/resolve_media") {
          return { url: `/img/${msg.media_content_id.split("/").pop()}` };
        }
        return {};
      },
    },
    _currentItem: {
      children: [1, 2, 3, 4].map((n) => ({
        media_content_id: `media-source://zip_image_viewer/lib/0${n}.png`,
        title: `0${n}.png`,
        media_class: "image",
        media_content_type: "image/png",
        can_play: true,
      })),
    },
  });

  for (const [lang, expectedLabel] of expectedRtlLabels) {
    windowObj.dispatchWindowEvent("show-dialog", {
      detail: {
        dialogTag: "hui-dialog-web-browser-play-media",
        dialogParams: {
          sourceType: "image/png",
          title: "01.png",
          sourceUrl: "/api/zip_image_viewer/item/lib/01.png",
        },
      },
      composedPath: () => [makePanel(lang)],
      preventDefault() {},
      stopImmediatePropagation() {},
    });
    await flushAsync();
    const sr = body.children[0].shadowRoot;
    assert.equal(
      sr.querySelector("#ziv-rtl").textContent,
      expectedLabel,
      `Language ${lang} mismatch`
    );
  }

  const host = body.children[0];
  const sr = host.shadowRoot;
  const keyEvent = (key, extra = {}) => ({
    key,
    target: host,
    composedPath: () => [host],
    preventDefault() {},
    stopPropagation() {},
    ...extra,
  });

  // Switch back to LTR with "r", cycle fit modes with "w"
  windowObj.dispatchWindowEvent("keydown", keyEvent("r"));
  assert.equal(sr.querySelector("#ziv-rtl").textContent, "LTR →");

  windowObj.dispatchWindowEvent("keydown", keyEvent("w"));
  assert.equal(sr.querySelector("#ziv-overlay").classList.contains("fit-fit_width"), true);
  windowObj.dispatchWindowEvent("keydown", keyEvent("w"));
  assert.equal(sr.querySelector("#ziv-overlay").classList.contains("fit-fit_height"), true);
  windowObj.dispatchWindowEvent("keydown", keyEvent("w"));
  assert.equal(sr.querySelector("#ziv-overlay").classList.contains("fit-original"), true);
  windowObj.dispatchWindowEvent("keydown", keyEvent("w"));
  assert.equal(sr.querySelector("#ziv-overlay").classList.contains("fit-contain"), true);

  // Page jump popover ("g") -> jump to page 4
  windowObj.dispatchWindowEvent("keydown", keyEvent("g"));
  assert.equal(sr.querySelector("#ziv-jump-popover").classList.contains("open"), true);
  sr.querySelector("#ziv-jump-input").value = "4";
  sr.querySelector("#ziv-jump-form").dispatch("submit");
  await flushAsync();
  assert.equal(sr.querySelector("#ziv-counter").textContent, "4 / 4");

  // Scrubber change -> jump to page 2
  const scrubber = sr.querySelector("#ziv-scrubber");
  scrubber.value = "2";
  scrubber.dispatch("input");
  assert.equal(sr.querySelector("#ziv-scrub-bubble").style.display, "block");
  scrubber.dispatch("change");
  await flushAsync();
  assert.equal(sr.querySelector("#ziv-counter").textContent, "2 / 4");

  // Touch swipe left in LTR -> advances to page 3
  const overlay = sr.querySelector("#ziv-overlay");
  overlay.dispatch("touchstart", { touches: [{ clientX: 300, clientY: 200 }] });
  overlay.dispatch("touchend", { changedTouches: [{ clientX: 180, clientY: 205 }] });
  await flushAsync();
  assert.equal(sr.querySelector("#ziv-counter").textContent, "3 / 4");

  // Help modal ("?") -> Escape closes modal first, second Escape closes lightbox
  windowObj.dispatchWindowEvent("keydown", keyEvent("?"));
  assert.equal(sr.querySelector("#ziv-help-popover").classList.contains("open"), true);
  windowObj.dispatchWindowEvent("keydown", keyEvent("Escape"));
  assert.equal(sr.querySelector("#ziv-help-popover").classList.contains("open"), false);
  assert.equal(host.style.display, "block");

  // Toggle slideshow on & off ("p")
  windowObj.dispatchWindowEvent("keydown", keyEvent("p"));
  assert.equal(sr.querySelector("#ziv-play").classList.contains("active"), true);
  windowObj.dispatchWindowEvent("keydown", keyEvent("p"));
  assert.equal(sr.querySelector("#ziv-play").classList.contains("active"), false);

  windowObj.dispatchWindowEvent("keydown", keyEvent("Escape"));
  assert.equal(host.style.display, "none");
});

test("enforces lightbox_scope modes (zip_image_viewer, all, disabled) and refreshes on location-changed", async () => {
  let activeScope = "zip_image_viewer";
  const fakeHass = {
    language: "zh-Hant",
    async callWS(msg) {
      if (msg.type === "zip_image_viewer/get_config") {
        return { lightbox_scope: activeScope };
      }
      if (msg.type === "media_source/resolve_media") {
        return { url: "/api/zip_image_viewer/item/lib/01.png" };
      }
      return {};
    },
  };

  const { windowObj, body } = createSandbox();
  windowObj.document.querySelector = (sel) =>
    sel === "home-assistant" ? { hass: fakeHass } : null;

  const fireShowDialog = ({ mediaContentId, sourceUrl, title }) => {
    let prevented = false;
    const panel = {
      tagName: "HA-PANEL-MEDIA-BROWSER",
      hass: fakeHass,
      _currentItem: {
        media_content_id: mediaContentId,
        children: [
          {
            media_content_id: `${mediaContentId}/${title}`,
            title,
            media_class: "image",
            media_content_type: "image/png",
            can_play: true,
          },
        ],
      },
    };
    windowObj.dispatchWindowEvent("show-dialog", {
      detail: {
        dialogTag: "hui-dialog-web-browser-play-media",
        dialogParams: { sourceType: "image/png", title, sourceUrl },
      },
      composedPath: () => [panel],
      preventDefault() {
        prevented = true;
      },
      stopImmediatePropagation() {},
    });
    return prevented;
  };

  // 1. Default scope = "zip_image_viewer": ignores Local Media, intercepts Zip Image Viewer
  assert.equal(
    fireShowDialog({
      mediaContentId: "media-source://media_source/local",
      sourceUrl: "/media/local/photo.png",
      title: "photo.png",
    }),
    false
  );
  assert.equal(body.children.length, 0);

  assert.equal(
    fireShowDialog({
      mediaContentId: "media-source://zip_image_viewer/lib",
      sourceUrl: "/api/zip_image_viewer/item/lib/01.png",
      title: "01.png",
    }),
    true
  );
  await flushAsync();
  assert.equal(body.children[0].style.display, "block");
  windowObj.dispatchWindowEvent("keydown", {
    key: "Escape",
    target: body.children[0],
    composedPath: () => [body.children[0]],
    preventDefault() {},
    stopPropagation() {},
  });

  // 2. Switch backend scope to "all" and fire location-changed -> intercepts Local Media too!
  activeScope = "all";
  windowObj.dispatchWindowEvent("location-changed", {});
  await flushAsync();
  assert.equal(
    fireShowDialog({
      mediaContentId: "media-source://media_source/local",
      sourceUrl: "/media/local/photo.png",
      title: "photo.png",
    }),
    true
  );
  await flushAsync();
  windowObj.dispatchWindowEvent("keydown", {
    key: "Escape",
    target: body.children[0],
    composedPath: () => [body.children[0]],
    preventDefault() {},
    stopPropagation() {},
  });

  // 3. Switch backend scope to "disabled" and fire location-changed -> ignores Zip Image Viewer too!
  activeScope = "disabled";
  windowObj.dispatchWindowEvent("location-changed", {});
  await flushAsync();
  assert.equal(
    fireShowDialog({
      mediaContentId: "media-source://zip_image_viewer/lib",
      sourceUrl: "/api/zip_image_viewer/item/lib/01.png",
      title: "01.png",
    }),
    false
  );
});

test("mobile UX: top/bottom-only HUD toggle, double-tap zoom + touch drag pan, and Back button close with scroll lock", async () => {
  const { windowObj, body, historyStack } = createSandbox();
  windowObj.innerWidth = 400;
  windowObj.innerHeight = 800;

  const panel = {
    tagName: "HA-PANEL-MEDIA-BROWSER",
    hass: {
      language: "zh-Hant",
      async callWS(msg) {
        if (msg.type === "zip_image_viewer/get_config") {
          return { lightbox_scope: "zip_image_viewer", default_reading_direction: "ltr" };
        }
        if (msg.type === "media_source/resolve_media") {
          return { url: `/api/zip_image_viewer/item/lib/${msg.media_content_id.split("/").pop()}` };
        }
        return {};
      },
    },
    _currentItem: {
      media_content_id: "media-source://zip_image_viewer/lib",
      children: [1, 2, 3].map((n) => ({
        media_content_id: `media-source://zip_image_viewer/lib/0${n}.png`,
        title: `0${n}.png`,
        media_class: "image",
        media_content_type: "image/png",
        can_play: true,
      })),
    },
  };

  windowObj.dispatchWindowEvent("show-dialog", {
    detail: {
      dialogTag: "hui-dialog-web-browser-play-media",
      dialogParams: {
        sourceType: "image/png",
        title: "01.png",
        sourceUrl: "/api/zip_image_viewer/item/lib/01.png",
      },
    },
    composedPath: () => [panel],
    preventDefault() {},
    stopImmediatePropagation() {},
  });
  await flushAsync();

  const host = body.children[0];
  const sr = host.shadowRoot;
  const overlay = sr.querySelector("#ziv-overlay");
  const stage = sr.querySelector("#ziv-stage");
  const inner = sr.querySelector("#ziv-inner");

  // Background scroll is locked and dummy history entry was pushed
  assert.equal(windowObj.document.documentElement.style.overflow, "hidden");
  assert.equal(windowObj.document.body.style.overflow, "hidden");
  assert.equal(historyStack.length, 2);

  // Hide HUD via top-zone click (y=50 < 22% of 800)
  stage.dispatch("click", { clientX: 200, clientY: 50 });
  assert.equal(overlay.classList.contains("hud-hidden"), true);

  // 1a. Horizontal touch swipe turns page WITHOUT showing HUD
  overlay.dispatch("touchstart", { touches: [{ clientX: 300, clientY: 400 }] });
  overlay.dispatch("touchend", { changedTouches: [{ clientX: 120, clientY: 405 }] });
  await flushAsync();
  assert.equal(sr.querySelector("#ziv-counter").textContent, "2 / 3");
  assert.equal(overlay.classList.contains("hud-hidden"), true);

  // 1b. Side tap (right edge, middle vertical band) turns page WITHOUT showing HUD
  await new Promise((r) => setTimeout(r, 460));
  stage.dispatch("click", { clientX: 360, clientY: 400 });
  await flushAsync();
  assert.equal(sr.querySelector("#ziv-counter").textContent, "3 / 3");
  assert.equal(overlay.classList.contains("hud-hidden"), true);

  // 1c. Center tap does NOT show HUD; bottom-zone tap DOES show HUD
  stage.dispatch("click", { clientX: 200, clientY: 400 });
  assert.equal(overlay.classList.contains("hud-hidden"), true);
  stage.dispatch("click", { clientX: 200, clientY: 750 });
  assert.equal(overlay.classList.contains("hud-hidden"), false);
  // Hide HUD again via top-zone tap
  stage.dispatch("click", { clientX: 200, clientY: 40 });
  assert.equal(overlay.classList.contains("hud-hidden"), true);

  // 2a. Double-tap zooms to 250% without showing HUD
  overlay.dispatch("touchstart", { touches: [{ clientX: 220, clientY: 420 }] });
  overlay.dispatch("touchend", { changedTouches: [{ clientX: 220, clientY: 420 }] });
  overlay.dispatch("touchstart", { touches: [{ clientX: 222, clientY: 422 }] });
  overlay.dispatch("touchend", { changedTouches: [{ clientX: 222, clientY: 422 }] });
  assert.equal(sr.querySelector("#ziv-zoom-label").textContent, "250%");
  assert.equal(overlay.classList.contains("hud-hidden"), true);
  const transformBeforePan = inner.style.transform;

  // 2b. Touch drag pans zoomed image and prevents background scroll
  let movePrevented = false;
  overlay.dispatch("touchstart", { touches: [{ clientX: 200, clientY: 400 }] });
  overlay.dispatch("touchmove", {
    touches: [{ clientX: 120, clientY: 310 }],
    preventDefault() {
      movePrevented = true;
    },
  });
  overlay.dispatch("touchend", { changedTouches: [{ clientX: 120, clientY: 310 }] });
  assert.equal(movePrevented, true);
  assert.notEqual(inner.style.transform, transformBeforePan);

  // 2c. Second double-tap zooms back to 100%
  overlay.dispatch("touchstart", { touches: [{ clientX: 200, clientY: 400 }] });
  overlay.dispatch("touchend", { changedTouches: [{ clientX: 200, clientY: 400 }] });
  overlay.dispatch("touchstart", { touches: [{ clientX: 200, clientY: 400 }] });
  overlay.dispatch("touchend", { changedTouches: [{ clientX: 200, clientY: 400 }] });
  assert.equal(sr.querySelector("#ziv-zoom-label").textContent, "100%");
  assert.equal(inner.style.transform, "translate3d(0px, 0px, 0) scale(1)");

  // 3. Mobile Back button (popstate) closes lightbox, blocks HA router, and unlocks scroll
  let stoppedForHA = false;
  windowObj.dispatchWindowEvent("popstate", {
    state: null,
    preventDefault() {},
    stopImmediatePropagation() {
      stoppedForHA = true;
    },
  });
  assert.equal(stoppedForHA, true);
  assert.equal(host.style.display, "none");
  assert.equal(windowObj.document.documentElement.style.overflow, "");
  assert.equal(windowObj.document.body.style.overflow, "");
});

test("cycles 1P / 2P / vertical scroll mode, uses SVG download icon, and downloads both pages in 2P spread", async () => {
  const { windowObj, body, storage } = createSandbox({
    imageSizes: {
      "/api/zip_image_viewer/item/book/01.jpg": { width: 800, height: 1200 },
      "/api/zip_image_viewer/item/book/02.jpg": { width: 800, height: 1200 },
      "/api/zip_image_viewer/item/book/03.jpg": { width: 800, height: 1200 },
    },
  });

  const downloads = [];
  const origCreateElement = windowObj.document.createElement;
  windowObj.document.createElement = (tag) => {
    const el = origCreateElement(tag);
    if (tag === "a") {
      el.click = () => {
        downloads.push({ href: el.href, download: el.download });
      };
    }
    return el;
  };

  const panel = {
    tagName: "HA-PANEL-MEDIA-BROWSER",
    hass: {
      locale: { language: "zh-Hant" },
      async callWS(msg) {
        if (msg.type === "zip_image_viewer/get_config") {
          return { lightbox_scope: "zip_image_viewer", preload_pages: 2 };
        }
        if (msg.type === "media_source/resolve_media") {
          const name = msg.media_content_id.split("/").pop();
          return { url: `/api/zip_image_viewer/item/book/${name}` };
        }
        return {};
      },
    },
    _currentItem: {
      media_content_id: "media-source://zip_image_viewer/book",
      children: [
        { media_content_id: "media-source://zip_image_viewer/book/01.jpg", title: "01.jpg", media_class: "image", can_play: true },
        { media_content_id: "media-source://zip_image_viewer/book/02.jpg", title: "02.jpg", media_class: "image", can_play: true },
        { media_content_id: "media-source://zip_image_viewer/book/03.jpg", title: "03.jpg", media_class: "image", can_play: true },
      ],
    },
  };

  windowObj.dispatchWindowEvent("show-dialog", {
    detail: {
      dialogTag: "hui-dialog-web-browser-play-media",
      dialogParams: {
        sourceType: "image/jpeg",
        sourceUrl: "/api/zip_image_viewer/item/book/01.jpg",
        title: "01.jpg",
      },
    },
    composedPath: () => [panel],
    preventDefault() {},
    stopImmediatePropagation() {},
  });
  await flushAsync();

  const host = body.children[0];
  const sr = host.shadowRoot;
  const overlay = sr.querySelector("#ziv-overlay");
  const spreadBtn = sr.querySelector("#ziv-spread");
  const downloadBtn = sr.querySelector("#ziv-download");
  const scrollList = sr.querySelector("#ziv-scroll-list");

  // SVG download icon replaces ambiguous ⬇ arrow
  assert.equal(sr.innerHTML.includes('class="ziv-btn-svg"'), true);
  assert.equal(sr.innerHTML.includes(">⬇<"), false);

  // 1P -> 2P spread: clicking download triggers both pages
  assert.equal(spreadBtn.textContent, "單頁");
  spreadBtn.click();
  await flushAsync();
  assert.equal(spreadBtn.textContent, "雙頁");
  assert.equal(storage.get("zip_image_viewer_lightbox_spread"), "spread");
  assert.equal(sr.querySelector("#ziv-counter").textContent, "1–2 / 3");

  downloadBtn.click();
  await new Promise((r) => setTimeout(r, 220));
  assert.equal(downloads.length, 2);
  assert.equal(downloads[0].download, "01.jpg");
  assert.equal(downloads[1].download, "02.jpg");

  // 2P -> Vertical scroll mode
  spreadBtn.click();
  await flushAsync();
  assert.equal(spreadBtn.textContent, "捲動");
  assert.equal(storage.get("zip_image_viewer_lightbox_spread"), "scroll");
  assert.equal(overlay.classList.contains("mode-scroll"), true);
  assert.equal(sr.querySelector("#ziv-prev").style.display, "none");
  assert.equal(scrollList.children.length, 3);

  // Vertical scroll -> 1P single mode
  spreadBtn.click();
  await flushAsync();
  assert.equal(spreadBtn.textContent, "單頁");
  assert.equal(overlay.classList.contains("mode-scroll"), false);
  assert.equal(storage.get("zip_image_viewer_lightbox_spread"), "single");
});



