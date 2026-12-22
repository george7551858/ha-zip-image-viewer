/**
 * Zip Image Viewer — Pro Image & Comic Lightbox (v1.0.0)
 * Shadow DOM encapsulated, 8-language i18n, backend WS config sync,
 * LTR/RTL reading direction, 1P/2P smart spread, fit modes, zoom/pan,
 * scrubber & page jump, slideshow, fullscreen, download, and shortcuts help.
 */
(() => {
  if (window.__zipImageViewerLightboxInstalled) {
    return;
  }
  window.__zipImageViewerLightboxInstalled = true;

  const STORAGE_KEYS = {
    rtl: "zip_image_viewer_lightbox_rtl",
    spread: "zip_image_viewer_lightbox_spread",
    fit: "zip_image_viewer_lightbox_fit",
    scope: "zip_image_viewer_lightbox_scope",
  };
  const VALID_SCOPES = ["zip_image_viewer", "all", "disabled"];
  const CONFIG_SYNC_TTL_MS = 5000;
  const FIT_MODES = ["contain", "fit_width", "fit_height", "original"];
  const SWIPE_THRESHOLD_PX = 44;
  const HUD_HIDE_DELAY_MS = 2500;
  const SLIDESHOW_INTERVAL_MS = 4000;
  const MIN_ZOOM = 1;
  const MAX_ZOOM = 5;
  const DOUBLE_TAP_ZOOM = 2.5;
  const LANDSCAPE_RATIO = 1.12;

  const I18N = {
    en: {
      ltr: "LTR →",
      rtl: "← RTL",
      ltrTitle: "Left-to-right reading (press R)",
      rtlTitle: "Right-to-left manga reading (press R)",
      onePage: "1P",
      twoPage: "2P",
      spreadTitle: "Toggle single / double-page spread (press D)",
      fit_contain: "Fit",
      fit_fit_width: "Width",
      fit_fit_height: "Height",
      fit_original: "1:1",
      fitTitle: "Cycle fit mode (press W)",
      slideshowStart: "Play",
      slideshowStop: "Pause",
      slideshowTitle: "Toggle slideshow (press P)",
      downloadTitle: "Download current image",
      fullscreenTitle: "Toggle fullscreen (press F)",
      helpTitle: "Keyboard shortcuts (press ?)",
      closeTitle: "Close (Esc)",
      prevTitle: "Left page",
      nextTitle: "Right page",
      zoomOutTitle: "Zoom out (-)",
      zoomInTitle: "Zoom in (+)",
      zoomResetTitle: "Reset zoom (0)",
      jumpLabel: "Go to page",
      jumpButton: "Go",
      helpHeading: "Keyboard Shortcuts",
      loadError: "Failed to load image",
      pageWord: "Page",
      sc_arrows: "Previous / next page (respects LTR/RTL)",
      sc_space: "Next page",
      sc_home_end: "First / last page",
      sc_dir: "Toggle LTR / RTL direction",
      sc_spread: "Toggle 1P / 2P spread",
      sc_fit: "Cycle fit mode (Fit / Width / Height / 1:1)",
      sc_zoom: "Zoom in / out / reset",
      sc_jump: "Jump to page",
      sc_play: "Toggle slideshow",
      sc_full: "Toggle fullscreen",
      sc_help: "Toggle shortcuts help",
      sc_esc: "Close lightbox",
    },
    "zh-Hant": {
      ltr: "左→右",
      rtl: "右→左",
      ltrTitle: "一般由左至右閱讀（按 R 切換）",
      rtlTitle: "漫畫由右至左閱讀（按 R 切換）",
      onePage: "單頁",
      twoPage: "雙頁",
      spreadTitle: "切換單頁／雙頁跨頁（按 D）",
      fit_contain: "自動",
      fit_fit_width: "適寬",
      fit_fit_height: "適高",
      fit_original: "1:1",
      fitTitle: "切換縮放貼合模式（按 W）",
      slideshowStart: "播放",
      slideshowStop: "暫停",
      slideshowTitle: "自動幻燈片播放（按 P）",
      downloadTitle: "下載目前圖片",
      fullscreenTitle: "切換全螢幕（按 F）",
      helpTitle: "鍵盤快捷鍵（按 ?）",
      closeTitle: "關閉（Esc）",
      prevTitle: "往左側翻頁",
      nextTitle: "往右側翻頁",
      zoomOutTitle: "縮小（-）",
      zoomInTitle: "放大（+）",
      zoomResetTitle: "重設縮放（0）",
      jumpLabel: "跳至頁碼",
      jumpButton: "前往",
      helpHeading: "鍵盤快捷鍵",
      loadError: "無法載入圖片",
      pageWord: "第",
      sc_arrows: "往左／右翻頁（依閱讀方向）",
      sc_space: "下一頁",
      sc_home_end: "第一頁／最後一頁",
      sc_dir: "切換左→右／右→左方向",
      sc_spread: "切換單頁／雙頁模式",
      sc_fit: "切換貼合模式（自動／適寬／適高／1:1）",
      sc_zoom: "放大／縮小／重設縮放",
      sc_jump: "跳轉至指定頁碼",
      sc_play: "切換自動幻燈片",
      sc_full: "切換全螢幕",
      sc_help: "顯示／隱藏快捷鍵說明",
      sc_esc: "關閉燈箱",
    },
    "zh-Hans": {
      ltr: "左→右",
      rtl: "右→左",
      ltrTitle: "一般从左至右阅读（按 R 切换）",
      rtlTitle: "漫画从右至左阅读（按 R 切换）",
      onePage: "单页",
      twoPage: "双页",
      spreadTitle: "切换单页／双页跨页（按 D）",
      fit_contain: "自动",
      fit_fit_width: "适宽",
      fit_fit_height: "适高",
      fit_original: "1:1",
      fitTitle: "切换缩放适配模式（按 W）",
      slideshowStart: "播放",
      slideshowStop: "暂停",
      slideshowTitle: "自动幻灯片播放（按 P）",
      downloadTitle: "下载当前图片",
      fullscreenTitle: "切换全屏（按 F）",
      helpTitle: "键盘快捷键（按 ?）",
      closeTitle: "关闭（Esc）",
      prevTitle: "向左侧翻页",
      nextTitle: "向右侧翻页",
      zoomOutTitle: "缩小（-）",
      zoomInTitle: "放大（+）",
      zoomResetTitle: "重置缩放（0）",
      jumpLabel: "跳至页码",
      jumpButton: "前往",
      helpHeading: "键盘快捷键",
      loadError: "无法加载图片",
      pageWord: "第",
      sc_arrows: "向左／右翻页（依阅读方向）",
      sc_space: "下一页",
      sc_home_end: "第一页／最后一页",
      sc_dir: "切换左→右／右→左方向",
      sc_spread: "切换单页／双页模式",
      sc_fit: "切换适配模式（自动／适宽／适高／1:1）",
      sc_zoom: "放大／缩小／重置缩放",
      sc_jump: "跳转至指定页码",
      sc_play: "切换自动幻灯片",
      sc_full: "切换全屏",
      sc_help: "显示／隐藏快捷键说明",
      sc_esc: "关闭灯箱",
    },
    ja: {
      ltr: "左→右",
      rtl: "←右から左",
      ltrTitle: "左から右へ読む（R キーで切替）",
      rtlTitle: "右から左へ読む・漫画（R キーで切替）",
      onePage: "単ページ",
      twoPage: "見開き",
      spreadTitle: "単ページ／見開き切替（D キー）",
      fit_contain: "全体",
      fit_fit_width: "幅",
      fit_fit_height: "高さ",
      fit_original: "1:1",
      fitTitle: "表示フィット切替（W キー）",
      slideshowStart: "再生",
      slideshowStop: "停止",
      slideshowTitle: "スライドショー切替（P キー）",
      downloadTitle: "現在の画像をダウンロード",
      fullscreenTitle: "全画面切替（F キー）",
      helpTitle: "ショートカット（? キー）",
      closeTitle: "閉じる（Esc）",
      prevTitle: "左へ",
      nextTitle: "右へ",
      zoomOutTitle: "縮小（-）",
      zoomInTitle: "拡大（+）",
      zoomResetTitle: "ズームリセット（0）",
      jumpLabel: "ページ移動",
      jumpButton: "移動",
      helpHeading: "キーボードショートカット",
      loadError: "画像を読み込めませんでした",
      pageWord: "ページ",
      sc_arrows: "前／次のページ（方向連動）",
      sc_space: "次のページ",
      sc_home_end: "最初／最後のページ",
      sc_dir: "読み方向切替（左→右／右→左）",
      sc_spread: "単ページ／見開き切替",
      sc_fit: "フィット切替（全体／幅／高さ／1:1）",
      sc_zoom: "拡大／縮小／リセット",
      sc_jump: "ページ番号で移動",
      sc_play: "スライドショー切替",
      sc_full: "全画面切替",
      sc_help: "ヘルプ表示切替",
      sc_esc: "閉じる",
    },
    ko: {
      ltr: "좌→우",
      rtl: "←우→좌",
      ltrTitle: "왼쪽에서 오른쪽으로 읽기 (R)",
      rtlTitle: "오른쪽에서 왼쪽으로 읽기 · 만화 (R)",
      onePage: "단면",
      twoPage: "양면",
      spreadTitle: "단면/양면 보기 전환 (D)",
      fit_contain: "맞춤",
      fit_fit_width: "너비",
      fit_fit_height: "높이",
      fit_original: "1:1",
      fitTitle: "화면 맞춤 모드 전환 (W)",
      slideshowStart: "재생",
      slideshowStop: "일시정지",
      slideshowTitle: "슬라이드쇼 전환 (P)",
      downloadTitle: "현재 이미지 다운로드",
      fullscreenTitle: "전체 화면 전환 (F)",
      helpTitle: "단축키 도움말 (?)",
      closeTitle: "닫기 (Esc)",
      prevTitle: "왼쪽 페이지",
      nextTitle: "오른쪽 페이지",
      zoomOutTitle: "축소 (-)",
      zoomInTitle: "확대 (+)",
      zoomResetTitle: "배율 초기화 (0)",
      jumpLabel: "페이지 이동",
      jumpButton: "이동",
      helpHeading: "키보드 단축키",
      loadError: "이미지를 불러올 수 없습니다",
      pageWord: "페이지",
      sc_arrows: "이전/다음 페이지 (방향 적용)",
      sc_space: "다음 페이지",
      sc_home_end: "처음/마지막 페이지",
      sc_dir: "읽기 방향 전환 (좌→우 / 우→좌)",
      sc_spread: "단면/양면 보기 전환",
      sc_fit: "화면 맞춤 전환 (맞춤/너비/높이/1:1)",
      sc_zoom: "확대 / 축소 / 초기화",
      sc_jump: "페이지 번호로 이동",
      sc_play: "슬라이드쇼 전환",
      sc_full: "전체 화면 전환",
      sc_help: "단축키 도움말 전환",
      sc_esc: "라이트박스 닫기",
    },
    de: {
      ltr: "L→R",
      rtl: "←R→L",
      ltrTitle: "Leserichtung links nach rechts (R)",
      rtlTitle: "Manga rechts nach links (R)",
      onePage: "1S",
      twoPage: "2S",
      spreadTitle: "Einzel-/Doppelseite umschalten (D)",
      fit_contain: "Einp.",
      fit_fit_width: "Breite",
      fit_fit_height: "Höhe",
      fit_original: "1:1",
      fitTitle: "Anpassungsmodus wechseln (W)",
      slideshowStart: "Start",
      slideshowStop: "Pause",
      slideshowTitle: "Diashow umschalten (P)",
      downloadTitle: "Aktuelles Bild herunterladen",
      fullscreenTitle: "Vollbild umschalten (F)",
      helpTitle: "Tastenkürzel (?)",
      closeTitle: "Schließen (Esc)",
      prevTitle: "Nach links",
      nextTitle: "Nach rechts",
      zoomOutTitle: "Verkleinern (-)",
      zoomInTitle: "Vergrößern (+)",
      zoomResetTitle: "Zoom zurücksetzen (0)",
      jumpLabel: "Gehe zu Seite",
      jumpButton: "OK",
      helpHeading: "Tastenkürzel",
      loadError: "Bild konnte nicht geladen werden",
      pageWord: "Seite",
      sc_arrows: "Vorherige / nächste Seite",
      sc_space: "Nächste Seite",
      sc_home_end: "Erste / letzte Seite",
      sc_dir: "L→R / R→L umschalten",
      sc_spread: "1- / 2-Seiten-Ansicht",
      sc_fit: "Anpassungsmodus wechseln",
      sc_zoom: "Zoomen / Zurücksetzen",
      sc_jump: "Zu Seite springen",
      sc_play: "Diashow umschalten",
      sc_full: "Vollbild umschalten",
      sc_help: "Hilfe umschalten",
      sc_esc: "Lightbox schließen",
    },
    fr: {
      ltr: "G→D",
      rtl: "←D→G",
      ltrTitle: "Lecture gauche à droite (R)",
      rtlTitle: "Lecture manga droite à gauche (R)",
      onePage: "1P",
      twoPage: "2P",
      spreadTitle: "Basculer simple / double page (D)",
      fit_contain: "Ajuster",
      fit_fit_width: "Largeur",
      fit_fit_height: "Hauteur",
      fit_original: "1:1",
      fitTitle: "Changer le mode d'ajustement (W)",
      slideshowStart: "Lire",
      slideshowStop: "Pause",
      slideshowTitle: "Diaporama (P)",
      downloadTitle: "Télécharger l'image",
      fullscreenTitle: "Plein écran (F)",
      helpTitle: "Raccourcis clavier (?)",
      closeTitle: "Fermer (Esc)",
      prevTitle: "Page à gauche",
      nextTitle: "Page à droite",
      zoomOutTitle: "Zoom arrière (-)",
      zoomInTitle: "Zoom avant (+)",
      zoomResetTitle: "Réinitialiser le zoom (0)",
      jumpLabel: "Aller à la page",
      jumpButton: "OK",
      helpHeading: "Raccourcis clavier",
      loadError: "Échec du chargement de l'image",
      pageWord: "Page",
      sc_arrows: "Page précédente / suivante",
      sc_space: "Page suivante",
      sc_home_end: "Première / dernière page",
      sc_dir: "Basculer G→D / D→G",
      sc_spread: "Simple / double page",
      sc_fit: "Changer le mode d'ajustement",
      sc_zoom: "Zoom avant / arrière / réinitialiser",
      sc_jump: "Aller à une page",
      sc_play: "Basculer le diaporama",
      sc_full: "Plein écran",
      sc_help: "Afficher l'aide",
      sc_esc: "Fermer la visionneuse",
    },
    es: {
      ltr: "I→D",
      rtl: "←D→I",
      ltrTitle: "Lectura de izquierda a derecha (R)",
      rtlTitle: "Lectura manga de derecha a izquierda (R)",
      onePage: "1P",
      twoPage: "2P",
      spreadTitle: "Alternar página simple / doble (D)",
      fit_contain: "Ajustar",
      fit_fit_width: "Ancho",
      fit_fit_height: "Alto",
      fit_original: "1:1",
      fitTitle: "Cambiar modo de ajuste (W)",
      slideshowStart: "Play",
      slideshowStop: "Pausa",
      slideshowTitle: "Presentación automática (P)",
      downloadTitle: "Descargar imagen actual",
      fullscreenTitle: "Pantalla completa (F)",
      helpTitle: "Atajos de teclado (?)",
      closeTitle: "Cerrar (Esc)",
      prevTitle: "Página izquierda",
      nextTitle: "Página derecha",
      zoomOutTitle: "Alejar (-)",
      zoomInTitle: "Acercar (+)",
      zoomResetTitle: "Restablecer zoom (0)",
      jumpLabel: "Ir a página",
      jumpButton: "Ir",
      helpHeading: "Atajos de teclado",
      loadError: "Error al cargar la imagen",
      pageWord: "Página",
      sc_arrows: "Página anterior / siguiente",
      sc_space: "Página siguiente",
      sc_home_end: "Primera / última página",
      sc_dir: "Cambiar dirección I→D / D→I",
      sc_spread: "Alternar vista 1P / 2P",
      sc_fit: "Cambiar modo de ajuste",
      sc_zoom: "Acercar / alejar / restablecer",
      sc_jump: "Saltar a página",
      sc_play: "Alternar presentación",
      sc_full: "Pantalla completa",
      sc_help: "Mostrar ayuda",
      sc_esc: "Cerrar visor",
    },
  };

  function resolveLanguage(hass) {
    const raw =
      (hass && hass.locale && hass.locale.language) ||
      (hass && hass.language) ||
      document.documentElement.lang ||
      navigator.language ||
      "en";
    const norm = String(raw).trim().toLowerCase().replace(/_/g, "-");
    if (norm === "zh-hant" || norm.startsWith("zh-tw") || norm.startsWith("zh-hk") || norm.startsWith("zh-mo")) {
      return "zh-Hant";
    }
    if (norm === "zh-hans" || norm.startsWith("zh-cn") || norm.startsWith("zh-sg") || norm === "zh") {
      return "zh-Hans";
    }
    const base = norm.split("-")[0];
    if (I18N[base]) {
      return base;
    }
    return "en";
  }

  function t(key) {
    const lang = resolveLanguage(state.hass);
    return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key;
  }

  function readStorage(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, String(value));
    } catch {
      // ignore storage quota errors
    }
  }

  let hostEl = null;
  let shadow = null;
  let els = {};

  let state = {
    open: false,
    hass: null,
    items: [],
    index: 0,
    displayedCount: 1,
    currentUrl: null,
    rtl: readStorage(STORAGE_KEYS.rtl) === "true",
    spread: readStorage(STORAGE_KEYS.spread) === "true",
    fitMode: FIT_MODES.includes(readStorage(STORAGE_KEYS.fit)) ? readStorage(STORAGE_KEYS.fit) : "contain",
    lightboxScope: VALID_SCOPES.includes(readStorage(STORAGE_KEYS.scope))
      ? readStorage(STORAGE_KEYS.scope)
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
    renderToken: 0,
    lastConfigSync: 0,
    historyPushed: false,
    ignoringNextPopState: false,
  };

  let hudTimer = null;
  let slideshowTimer = null;
  let singleTapTimer = null;
  let touchStartX = 0;
  let touchStartY = 0;
  let touchTracking = false;
  let touchPanning = false;
  let touchPanOriginX = 0;
  let touchPanOriginY = 0;
  let touchMoved = false;
  let pinchActive = false;
  let pinchStartDist = 0;
  let pinchStartZoom = 1;
  let lastTapTime = 0;
  let lastTapX = 0;
  let lastTapY = 0;
  let suppressClickUntil = 0;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragOriginX = 0;
  let dragOriginY = 0;
  let didDragMove = false;
  let savedScrollStyles = null;

  function isImageItem(item) {
    if (!item || !item.can_play) {
      return false;
    }
    if (item.media_class === "image") {
      return true;
    }
    return typeof item.media_content_type === "string" && item.media_content_type.startsWith("image/");
  }

  function findMediaBrowserPanel(event) {
    const path = typeof event.composedPath === "function" ? event.composedPath() : [];
    for (const node of path) {
      if (node && node.tagName && node.tagName.toLowerCase() === "ha-panel-media-browser") {
        return node;
      }
    }
    return null;
  }

  function isZipImageViewerContext(currentItem, sourceUrl) {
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

  function findGlobalHass() {
    if (state.hass) {
      return state.hass;
    }
    if (document && typeof document.querySelector === "function") {
      const haEl = document.querySelector("home-assistant");
      if (haEl && haEl.hass) {
        return haEl.hass;
      }
    }
    return null;
  }

  async function syncBackendConfig(hass, force = false) {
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
      if (cfg && typeof cfg === "object") {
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
        if (state.open) {
          applyLocalizedUI();
          applyFitClass();
          updateDirectionUI();
        }
      }
    } catch {
      // backend WS command unavailable; use local defaults
    }
  }

  function bootstrapBackendConfig() {
    let attempts = 0;
    const trySync = () => {
      const hass = findGlobalHass();
      if (hass) {
        syncBackendConfig(hass, true);
        return;
      }
      attempts += 1;
      if (attempts < 15) {
        setTimeout(trySync, 500);
      }
    };
    if (document && typeof document.querySelector === "function") {
      trySync();
    }
  }

  async function resolveItemUrl(item) {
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

  function loadImageMeta(url) {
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

  function isLandscape(meta) {
    return meta && meta.width > 0 && meta.height > 0 && meta.width > meta.height * LANDSCAPE_RATIO;
  }

  function preloadAround(centerIdx) {
    const ahead = state.preloadPages;
    for (let offset = 1; offset <= ahead; offset += 1) {
      preloadIndex(centerIdx + offset);
    }
    if (ahead > 0) {
      preloadIndex(centerIdx - 1);
    }
  }

  function preloadIndex(idx) {
    if (idx < 0 || idx >= state.items.length) {
      return;
    }
    resolveItemUrl(state.items[idx])
      .then((url) => {
        if (url) {
          loadImageMeta(url).catch(() => {});
        }
      })
      .catch(() => {});
  }

  function clampPan() {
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

  function applyZoomTransform() {
    if (!els.inner) {
      return;
    }
    els.inner.style.transform = `translate3d(${state.panX}px, ${state.panY}px, 0) scale(${state.zoom})`;
    els.stage.classList.toggle("zoomed", state.zoom > 1.001);
    els.zoomLabel.textContent = `${Math.round(state.zoom * 100)}%`;
  }

  function resetZoom() {
    state.zoom = 1;
    state.panX = 0;
    state.panY = 0;
    applyZoomTransform();
  }

  function setZoom(nextZoom) {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
    state.zoom = Math.round(clamped * 100) / 100;
    clampPan();
    applyZoomTransform();
  }

  function toggleDoubleTapZoom(clientX, clientY) {
    if (state.zoom > 1.05) {
      resetZoom();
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
    clampPan();
    applyZoomTransform();
  }

  function lockBackgroundScroll() {
    if (savedScrollStyles) {
      return;
    }
    const docEl = document && document.documentElement;
    const bodyEl = document && document.body;
    savedScrollStyles = {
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
  }

  function unlockBackgroundScroll() {
    if (!savedScrollStyles) {
      return;
    }
    const docEl = document && document.documentElement;
    const bodyEl = document && document.body;
    if (docEl && docEl.style) {
      docEl.style.overflow = savedScrollStyles.docOverflow;
      docEl.style.overscrollBehavior = savedScrollStyles.docOverscroll;
    }
    if (bodyEl && bodyEl.style) {
      bodyEl.style.overflow = savedScrollStyles.bodyOverflow;
      bodyEl.style.overscrollBehavior = savedScrollStyles.bodyOverscroll;
    }
    savedScrollStyles = null;
  }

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
    closeLightbox({ fromPopState: true });
  }

  function applyFitClass() {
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
    if (!els.spreadBtn) {
      return;
    }
    els.spreadBtn.textContent = state.spread ? t("twoPage") : t("onePage");
    els.spreadBtn.title = t("spreadTitle");
    els.spreadBtn.classList.toggle("active", state.spread);
  }

  function updateSlideshowUI() {
    if (!els.playBtn) {
      return;
    }
    els.playBtn.textContent = state.slideshow ? `⏸ ${t("slideshowStop")}` : `▶ ${t("slideshowStart")}`;
    els.playBtn.title = t("slideshowTitle");
    els.playBtn.classList.toggle("active", state.slideshow);
  }

  function applyLocalizedUI() {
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
    els.closeBtn.title = t("closeTitle");
    els.closeBtn.setAttribute("aria-label", t("closeTitle"));
    els.prevBtn.title = t("prevTitle");
    els.prevBtn.setAttribute("aria-label", t("prevTitle"));
    els.nextBtn.title = t("nextTitle");
    els.nextBtn.setAttribute("aria-label", t("nextTitle"));
    els.downloadBtn.title = t("downloadTitle");
    els.downloadBtn.setAttribute("aria-label", t("downloadTitle"));
    els.fullscreenBtn.title = t("fullscreenTitle");
    els.fullscreenBtn.setAttribute("aria-label", t("fullscreenTitle"));
    els.helpBtn.title = t("helpTitle");
    els.helpBtn.setAttribute("aria-label", t("helpTitle"));
    els.zoomOutBtn.title = t("zoomOutTitle");
    els.zoomInBtn.title = t("zoomInTitle");
    els.zoomLabel.title = t("zoomResetTitle");
    els.jumpLabel.textContent = t("jumpLabel");
    els.jumpSubmit.textContent = t("jumpButton");
    renderHelpContent();
  }

  function renderHelpContent() {
    if (!els.helpBody) {
      return;
    }
    const rows = [
      ["← / →", t("sc_arrows")],
      ["Space", t("sc_space")],
      ["Home / End", t("sc_home_end")],
      ["R", t("sc_dir")],
      ["D", t("sc_spread")],
      ["W", t("sc_fit")],
      ["+ / - / 0", t("sc_zoom")],
      ["G", t("sc_jump")],
      ["P", t("sc_play")],
      ["F", t("sc_full")],
      ["?", t("sc_help")],
      ["Esc", t("sc_esc")],
    ];
    els.helpHeading.textContent = t("helpHeading");
    els.helpBody.innerHTML = rows
      .map(
        ([key, desc]) =>
          `<div class="ziv-help-row"><kbd>${key}</kbd><span>${desc}</span></div>`
      )
      .join("");
  }

  function setHudVisible(visible) {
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
    if (hudTimer) {
      clearTimeout(hudTimer);
      hudTimer = null;
    }
    if (!state.helpOpen && !state.jumpOpen && !state.scrubbing) {
      hudTimer = setTimeout(() => {
        if (state.open && !state.helpOpen && !state.jumpOpen && !state.scrubbing) {
          setHudVisible(false);
        }
      }, HUD_HIDE_DELAY_MS);
    }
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
      const nextIdx = state.index + state.displayedCount;
      if (nextIdx >= state.items.length) {
        goTo(0);
      } else {
        goTo(nextIdx);
      }
    }, SLIDESHOW_INTERVAL_MS);
  }

  function toggleHelp(forceState) {
    state.helpOpen = typeof forceState === "boolean" ? forceState : !state.helpOpen;
    if (state.helpOpen) {
      state.jumpOpen = false;
      els.jumpPopover.classList.remove("open");
    }
    els.helpPopover.classList.toggle("open", state.helpOpen);
    bumpHud();
  }

  function toggleJump(forceState) {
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

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      const target = hostEl || document.documentElement;
      if (target.requestFullscreen) {
        target.requestFullscreen().catch(() => {});
      }
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  function downloadCurrentImage() {
    if (!state.currentUrl) {
      return;
    }
    const item = state.items[state.index];
    const link = document.createElement("a");
    link.href = state.currentUrl;
    link.download = (item && item.title) || "image";
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function updateCounterAndScrubber() {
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

  function updateNavButtons() {
    if (!els.prevBtn || !els.nextBtn) {
      return;
    }
    const hasMultiple = state.items.length > 1;
    els.prevBtn.style.display = hasMultiple ? "flex" : "none";
    els.nextBtn.style.display = hasMultiple ? "flex" : "none";

    const atStart = state.index <= 0;
    const atEnd = state.index + state.displayedCount >= state.items.length;

    els.prevBtn.disabled = state.rtl ? atEnd : atStart;
    els.nextBtn.disabled = state.rtl ? atStart : atEnd;
  }

  function stepLogical(delta) {
    if (delta > 0) {
      const target = state.index + state.displayedCount;
      if (target < state.items.length) {
        goTo(target);
      }
    } else if (delta < 0 && state.index > 0) {
      const backStep = state.spread && state.index >= 2 ? 2 : 1;
      const target = Math.max(0, state.index - backStep);
      // Avoid stranding a landscape page paired with the one we stepped back from
      if (state.spread && backStep === 2) {
        const cachedUrl = state.items[target] && state.sizeCache.get(state.items[target].__resolvedUrl);
        if (cachedUrl && isLandscape(cachedUrl)) {
          goTo(state.index - 1);
          return;
        }
      }
      goTo(target);
    }
  }

  function stepByVisualSide(side) {
    if (state.rtl) {
      stepLogical(side === "left" ? 1 : -1);
    } else {
      stepLogical(side === "right" ? 1 : -1);
    }
  }

  async function goTo(newIndex) {
    if (!state.open || newIndex < 0 || newIndex >= state.items.length) {
      return;
    }
    state.index = newIndex;
    state.displayedCount = 1;
    resetZoom();
    els.errorBanner.style.display = "none";

    const token = ++state.renderToken;
    const item = state.items[newIndex];

    updateCounterAndScrubber();
    updateNavButtons();
    els.spinner.style.display = "block";
    els.inner.style.opacity = "0.35";

    try {
      const url1 = await resolveItemUrl(item);
      if (token !== state.renderToken || !state.open) {
        return;
      }
      if (!url1) {
        els.spinner.style.display = "none";
        els.errorBanner.textContent = t("loadError");
        els.errorBanner.style.display = "block";
        return;
      }
      item.__resolvedUrl = url1;
      const meta1 = await loadImageMeta(url1);
      if (token !== state.renderToken || !state.open) {
        return;
      }

      let meta2 = null;
      if (
        state.spread &&
        newIndex + 1 < state.items.length &&
        !isLandscape(meta1)
      ) {
        try {
          const item2 = state.items[newIndex + 1];
          const url2 = await resolveItemUrl(item2);
          if (url2 && token === state.renderToken && state.open) {
            item2.__resolvedUrl = url2;
            const candidate = await loadImageMeta(url2);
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
        els.img2.src = meta2.url;
        els.img2.alt = state.items[newIndex + 1].title || "";
        els.img2.style.display = "block";
        state.displayedCount = 2;
      } else {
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

      updateCounterAndScrubber();
      updateNavButtons();
      preloadAround(newIndex + state.displayedCount - 1);
    } catch {
      if (token === state.renderToken && state.open) {
        els.spinner.style.display = "none";
        els.inner.style.opacity = "1";
        els.errorBanner.textContent = t("loadError");
        els.errorBanner.style.display = "block";
      }
    }
  }

  function closeLightbox({ fromPopState = false } = {}) {
    if (!state.open) {
      return;
    }
    state.open = false;
    state.renderToken += 1;
    stopSlideshow();
    if (hudTimer) {
      clearTimeout(hudTimer);
      hudTimer = null;
    }
    if (singleTapTimer) {
      clearTimeout(singleTapTimer);
      singleTapTimer = null;
    }
    state.helpOpen = false;
    state.jumpOpen = false;
    if (els.helpPopover) {
      els.helpPopover.classList.remove("open");
    }
    if (els.jumpPopover) {
      els.jumpPopover.classList.remove("open");
    }
    if (document.fullscreenElement === hostEl && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    if (hostEl) {
      hostEl.style.display = "none";
    }
    if (els.img1) {
      els.img1.removeAttribute("src");
    }
    if (els.img2) {
      els.img2.removeAttribute("src");
    }
    unlockBackgroundScroll();
    window.removeEventListener("keydown", handleKeyDown, true);
    window.removeEventListener("mousemove", handleMouseMove, true);
    window.removeEventListener("mouseup", handleMouseUp, true);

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
  }

  function handleMouseMove(ev) {
    if (!state.open) {
      return;
    }
    if (isDragging && state.zoom > 1.001) {
      const dx = ev.clientX - dragStartX;
      const dy = ev.clientY - dragStartY;
      if (Math.hypot(dx, dy) > 4) {
        didDragMove = true;
      }
      state.panX = dragOriginX + dx;
      state.panY = dragOriginY + dy;
      clampPan();
      applyZoomTransform();
    }
  }

  function handleMouseUp() {
    isDragging = false;
    if (els.stage) {
      els.stage.classList.remove("dragging");
    }
  }

  function handleKeyDown(ev) {
    if (!state.open) {
      return;
    }
    const target = ev.composedPath ? ev.composedPath()[0] : ev.target;
    const isInput = target && target.tagName && target.tagName.toLowerCase() === "input";
    if (isInput) {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        toggleJump(false);
      }
      return;
    }

    const key = ev.key;
    if (key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      if (state.helpOpen) {
        toggleHelp(false);
      } else if (state.jumpOpen) {
        toggleJump(false);
      } else {
        closeLightbox();
      }
    } else if (key === "ArrowLeft") {
      ev.preventDefault();
      ev.stopPropagation();
      stepByVisualSide("left");
    } else if (key === "ArrowRight") {
      ev.preventDefault();
      ev.stopPropagation();
      stepByVisualSide("right");
    } else if (key === " ") {
      ev.preventDefault();
      ev.stopPropagation();
      stepLogical(1);
    } else if (key === "Home") {
      ev.preventDefault();
      ev.stopPropagation();
      goTo(0);
    } else if (key === "End") {
      ev.preventDefault();
      ev.stopPropagation();
      goTo(state.items.length - 1);
    } else if (key === "r" || key === "R") {
      ev.preventDefault();
      ev.stopPropagation();
      state.rtl = !state.rtl;
      writeStorage(STORAGE_KEYS.rtl, state.rtl);
      updateDirectionUI();
      bumpHud();
    } else if (key === "d" || key === "D") {
      ev.preventDefault();
      ev.stopPropagation();
      state.spread = !state.spread;
      writeStorage(STORAGE_KEYS.spread, state.spread);
      updateSpreadUI();
      goTo(state.index);
      bumpHud();
    } else if (key === "w" || key === "W") {
      ev.preventDefault();
      ev.stopPropagation();
      const idx = FIT_MODES.indexOf(state.fitMode);
      state.fitMode = FIT_MODES[(idx + 1) % FIT_MODES.length];
      writeStorage(STORAGE_KEYS.fit, state.fitMode);
      resetZoom();
      applyFitClass();
      bumpHud();
    } else if (key === "+" || key === "=") {
      ev.preventDefault();
      ev.stopPropagation();
      setZoom(state.zoom + 0.35);
      bumpHud();
    } else if (key === "-" || key === "_") {
      ev.preventDefault();
      ev.stopPropagation();
      setZoom(state.zoom - 0.35);
      bumpHud();
    } else if (key === "0") {
      ev.preventDefault();
      ev.stopPropagation();
      resetZoom();
      bumpHud();
    } else if (key === "f" || key === "F") {
      ev.preventDefault();
      ev.stopPropagation();
      toggleFullscreen();
      bumpHud();
    } else if (key === "p" || key === "P") {
      ev.preventDefault();
      ev.stopPropagation();
      toggleSlideshow();
      bumpHud();
    } else if (key === "g" || key === "G") {
      ev.preventDefault();
      ev.stopPropagation();
      toggleJump();
    } else if (key === "?" || (key === "/" && ev.shiftKey)) {
      ev.preventDefault();
      ev.stopPropagation();
      toggleHelp();
    }
  }

  function ensureOverlay() {
    if (hostEl) {
      return;
    }

    hostEl = document.createElement("div");
    hostEl.id = "ziv-lightbox-host";
    hostEl.style.cssText =
      "position:fixed;inset:0;z-index:99999;display:none;pointer-events:auto;";
    shadow = hostEl.attachShadow({ mode: "open" });

    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        *, *::before, *::after { box-sizing: border-box; }
        #ziv-overlay {
          position: fixed;
          inset: 0;
          background: rgba(8, 10, 15, 0.96);
          color: #f8fafc;
          display: flex;
          flex-direction: column;
          user-select: none;
          -webkit-user-select: none;
          font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          overflow: hidden;
          overscroll-behavior: contain;
        }
        .ziv-chrome {
          transition: opacity 0.22s ease, transform 0.22s ease;
        }
        #ziv-overlay.hud-hidden .ziv-chrome {
          opacity: 0;
          pointer-events: none;
        }
        #ziv-overlay.hud-hidden #ziv-topbar { transform: translateY(-8px); }
        #ziv-overlay.hud-hidden #ziv-bottombar { transform: translateY(8px); }

        #ziv-topbar {
          position: fixed;
          top: 0; left: 0; right: 0;
          min-height: 54px;
          padding: 8px 12px;
          display: flex;
          align-items: center;
          gap: 8px;
          background: linear-gradient(to bottom, rgba(8, 10, 15, 0.88), rgba(8, 10, 15, 0.48), transparent);
          z-index: 5;
          flex-wrap: nowrap;
        }
        #ziv-brand-icon {
          width: 26px;
          height: 26px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.45));
        }
        #ziv-brand-icon svg {
          width: 100%;
          height: 100%;
          display: block;
        }
        #ziv-counter {
          font-size: 13px;
          font-weight: 600;
          padding: 5px 11px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.14);
          border: 1px solid rgba(255, 255, 255, 0.16);
          backdrop-filter: blur(12px);
          color: #fff;
          cursor: pointer;
          white-space: nowrap;
          font-variant-numeric: tabular-nums;
          transition: background 0.15s ease;
        }
        #ziv-counter:hover { background: rgba(255, 255, 255, 0.26); }
        #ziv-title {
          flex: 1;
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-size: 13px;
          opacity: 0.9;
        }
        .ziv-controls {
          display: flex;
          align-items: center;
          gap: 5px;
          flex-shrink: 0;
        }
        .ziv-btn {
          height: 32px;
          padding: 0 9px;
          border-radius: 8px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.11);
          backdrop-filter: blur(12px);
          color: #f8fafc;
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
          white-space: nowrap;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .ziv-btn:hover { background: rgba(255, 255, 255, 0.24); }
        .ziv-btn.active {
          background: rgba(37, 99, 235, 0.72);
          border-color: rgba(147, 197, 253, 0.65);
        }
        .ziv-btn.icon-btn {
          width: 32px;
          padding: 0;
          font-size: 14px;
        }
        .ziv-btn.close-btn {
          background: rgba(239, 68, 68, 0.22);
          border-color: rgba(248, 113, 113, 0.35);
        }
        .ziv-btn.close-btn:hover { background: rgba(239, 68, 68, 0.55); }

        #ziv-stage {
          position: relative;
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          touch-action: none;
          overscroll-behavior: none;
          cursor: default;
        }
        #ziv-overlay.fit-fit_width #ziv-stage,
        #ziv-overlay.fit-original #ziv-stage {
          overflow: auto;
          align-items: flex-start;
          touch-action: pan-y;
        }
        #ziv-overlay #ziv-stage.zoomed {
          cursor: grab;
          touch-action: none;
          overflow: hidden;
        }
        #ziv-stage.dragging { cursor: grabbing; }

        #ziv-inner {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          transform-origin: center center;
          transition: opacity 0.12s ease;
          padding: 58px 10px 66px;
          max-width: 100%;
          min-height: 100%;
        }
        #ziv-inner.rtl-spread { flex-direction: row-reverse; }

        .ziv-img {
          display: block;
          pointer-events: auto;
          -webkit-user-drag: none;
          border-radius: 2px;
        }
        #ziv-img2 { display: none; }

        #ziv-overlay.fit-contain .ziv-img {
          max-width: 96vw;
          max-height: calc(100vh - 88px);
          object-fit: contain;
        }
        #ziv-overlay.fit-contain #ziv-inner.is-spread .ziv-img {
          max-width: 48vw;
        }
        #ziv-overlay.fit-fit_width .ziv-img {
          width: 96vw;
          max-width: 96vw;
          height: auto;
        }
        #ziv-overlay.fit-fit_width #ziv-inner.is-spread .ziv-img {
          width: 47vw;
          max-width: 47vw;
        }
        #ziv-overlay.fit-fit_height .ziv-img {
          height: calc(100vh - 88px);
          max-height: calc(100vh - 88px);
          width: auto;
        }
        #ziv-overlay.fit-original .ziv-img {
          max-width: none;
          max-height: none;
          width: auto;
          height: auto;
        }

        #ziv-spinner {
          position: fixed;
          top: 50%; left: 50%;
          transform: translate(-50%, -50%);
          width: 40px; height: 40px;
          border: 3px solid rgba(255, 255, 255, 0.22);
          border-top-color: #60a5fa;
          border-radius: 50%;
          animation: ziv-spin 0.75s linear infinite;
          display: none;
          z-index: 4;
          pointer-events: none;
        }
        @keyframes ziv-spin { to { transform: translate(-50%, -50%) rotate(360deg); } }

        #ziv-error {
          position: fixed;
          top: 50%; left: 50%;
          transform: translate(-50%, -50%);
          padding: 12px 20px;
          border-radius: 12px;
          background: rgba(127, 29, 29, 0.85);
          border: 1px solid rgba(248, 113, 113, 0.45);
          color: #fef2f2;
          font-size: 14px;
          display: none;
          z-index: 4;
        }

        .ziv-nav {
          position: fixed;
          top: 50%;
          transform: translateY(-50%);
          width: 48px;
          height: 68px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 14px;
          background: rgba(15, 23, 42, 0.45);
          backdrop-filter: blur(12px);
          color: #fff;
          font-size: 30px;
          line-height: 1;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 5;
          transition: background 0.15s ease, opacity 0.2s ease;
        }
        .ziv-nav:hover:not(:disabled) { background: rgba(37, 99, 235, 0.55); }
        .ziv-nav:disabled { opacity: 0.16; cursor: default; }
        #ziv-prev { left: 12px; }
        #ziv-next { right: 12px; }

        #ziv-bottombar {
          position: fixed;
          bottom: 0; left: 0; right: 0;
          padding: 10px 16px 14px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 12px;
          background: linear-gradient(to top, rgba(8, 10, 15, 0.88), rgba(8, 10, 15, 0.42), transparent);
          z-index: 5;
        }
        #ziv-scrubber-wrap {
          display: flex;
          align-items: center;
          gap: 10px;
          flex: 1;
          max-width: 680px;
          padding: 6px 14px;
          border-radius: 999px;
          background: rgba(15, 23, 42, 0.62);
          border: 1px solid rgba(255, 255, 255, 0.14);
          backdrop-filter: blur(12px);
        }
        #ziv-scrubber {
          width: 100%;
          accent-color: #3b82f6;
          cursor: pointer;
          height: 4px;
        }
        #ziv-scrub-bubble {
          position: fixed;
          bottom: 62px;
          left: 50%;
          transform: translateX(-50%);
          padding: 5px 12px;
          border-radius: 999px;
          background: rgba(37, 99, 235, 0.92);
          color: #fff;
          font-size: 13px;
          font-weight: 600;
          display: none;
          z-index: 7;
          pointer-events: none;
          font-variant-numeric: tabular-nums;
        }
        .ziv-zoom-group {
          display: flex;
          align-items: center;
          gap: 3px;
          padding: 2px 4px;
          border-radius: 10px;
          background: rgba(15, 23, 42, 0.62);
          border: 1px solid rgba(255, 255, 255, 0.14);
          backdrop-filter: blur(12px);
        }
        .ziv-zoom-btn {
          width: 26px; height: 26px;
          border: none;
          border-radius: 6px;
          background: transparent;
          color: #f8fafc;
          font-size: 15px;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .ziv-zoom-btn:hover { background: rgba(255, 255, 255, 0.18); }
        #ziv-zoom-label {
          font-size: 12px;
          min-width: 42px;
          text-align: center;
          cursor: pointer;
          font-variant-numeric: tabular-nums;
        }

        .ziv-popover {
          position: fixed;
          display: none;
          background: rgba(15, 23, 42, 0.94);
          border: 1px solid rgba(255, 255, 255, 0.18);
          backdrop-filter: blur(18px);
          border-radius: 14px;
          padding: 14px 16px;
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
          z-index: 10;
          color: #f8fafc;
        }
        .ziv-popover.open { display: block; }

        #ziv-jump-popover {
          top: 56px;
          left: 14px;
        }
        #ziv-jump-form {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        #ziv-jump-input {
          width: 78px;
          padding: 6px 8px;
          border-radius: 8px;
          border: 1px solid rgba(255, 255, 255, 0.25);
          background: rgba(255, 255, 255, 0.08);
          color: #fff;
          font-size: 14px;
          outline: none;
        }
        #ziv-jump-input:focus { border-color: #60a5fa; }

        #ziv-help-popover {
          top: 56px;
          right: 14px;
          width: min(340px, calc(100vw - 28px));
        }
        #ziv-help-heading {
          font-size: 14px;
          font-weight: 700;
          margin: 0 0 10px;
          color: #93c5fd;
        }
        .ziv-help-row {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 12.5px;
          padding: 4px 0;
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
        }
        .ziv-help-row:last-child { border-bottom: none; }
        .ziv-help-row kbd {
          min-width: 78px;
          padding: 2px 6px;
          border-radius: 6px;
          background: rgba(255, 255, 255, 0.12);
          border: 1px solid rgba(255, 255, 255, 0.18);
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 11px;
          text-align: center;
          color: #e2e8f0;
          flex-shrink: 0;
        }

        @media (max-width: 680px) {
          #ziv-title { display: none; }
          #ziv-brand-icon { width: 22px; height: 22px; }
          #ziv-topbar { gap: 4px; padding: 6px 8px; flex-wrap: wrap; }
          .ziv-btn { height: 30px; padding: 0 7px; font-size: 11px; }
          .ziv-btn.icon-btn { width: 30px; }
          .ziv-nav { width: 36px; height: 52px; font-size: 24px; }
          #ziv-prev { left: 6px; }
          #ziv-next { right: 6px; }
          #ziv-bottombar { padding: 8px 10px 12px; gap: 6px; }
        }
      </style>

      <div id="ziv-overlay" class="fit-contain">
        <div id="ziv-topbar" class="ziv-chrome">
          <span id="ziv-brand-icon" title="Zip Image Viewer" aria-label="Zip Image Viewer">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
              <defs>
                <linearGradient id="ziv-icon-bg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stop-color="#22B2F2"/>
                  <stop offset="1" stop-color="#0072BC"/>
                </linearGradient>
                <linearGradient id="ziv-icon-front" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stop-color="#FFFFFF"/>
                  <stop offset="1" stop-color="#E6F4FD"/>
                </linearGradient>
                <linearGradient id="ziv-icon-photo" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stop-color="#19A3E6"/>
                  <stop offset="1" stop-color="#0068B0"/>
                </linearGradient>
                <filter id="ziv-icon-shadow" x="-20%" y="-20%" width="140%" height="150%">
                  <feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#003A66" flood-opacity="0.24"/>
                </filter>
              </defs>
              <path fill="url(#ziv-icon-bg)" d="M175 0H337C387.4 0 412.6 0 439.7 8.6C469.3 19.4 492.6 42.7 503.4 72.3C512 99.4 512 124.6 512 175V337C512 387.4 512 412.6 503.4 439.7C492.6 469.3 469.3 492.6 439.7 503.4C412.6 512 387.4 512 337 512H175C124.6 512 99.4 512 72.3 503.4C42.7 492.6 19.4 469.3 8.6 439.7C0 412.6 0 387.4 0 337V175C0 124.6 0 99.4 8.6 72.3C19.4 42.7 42.7 19.4 72.3 8.6C99.4 0 124.6 0 175 0Z"/>
              <g filter="url(#ziv-icon-shadow)">
                <path fill="#BFE3F8" d="M86 152Q86 120 118 120H196Q211 120 221 131L238 150H394Q426 150 426 182V250H86Z"/>
              </g>
              <rect x="86" y="174" width="340" height="220" rx="32" fill="url(#ziv-icon-front)" filter="url(#ziv-icon-shadow)"/>
              <g fill="#0A7CC4">
                <path id="ziv-icon-teeth" d="M139 136h12a4 4 0 0 1 0 9h-12a4 4 0 0 1 0-9ZM139 160h12a4 4 0 0 1 0 9h-12a4 4 0 0 1 0-9ZM139 184h12a4 4 0 0 1 0 9h-12a4 4 0 0 1 0-9ZM139 208h12a4 4 0 0 1 0 9h-12a4 4 0 0 1 0-9ZM139 232h12a4 4 0 0 1 0 9h-12a4 4 0 0 1 0-9Z"/>
                <use href="#ziv-icon-teeth" transform="translate(14 12)"/>
                <rect x="136" y="256" width="32" height="28" rx="10"/>
                <path fill-rule="evenodd" d="M145 280h14l7 45q2 19-14 19t-14-19ZM152 307a5 5 0 0 0-5 5v13a5 5 0 0 0 10 0v-13a5 5 0 0 0-5-5Z"/>
              </g>
              <rect x="214" y="214" width="188" height="156" rx="28" fill="url(#ziv-icon-photo)"/>
              <g fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" opacity="0.9">
                <path d="M232 254V244Q232 232 244 232H254M362 232H372Q384 232 384 244V254M232 330V340Q232 352 244 352H254M362 352H372Q384 352 384 340V330"/>
              </g>
              <circle cx="338" cy="264" r="13" fill="#FFFFFF"/>
              <path fill="#FFFFFF" d="M253 329L287 286Q294 278 301 286L319 308L328 298Q334 292 340 298L364 328Q368 336 359 336H258Q248 336 253 329Z"/>
            </svg>
          </span>
          <button id="ziv-counter" type="button">1 / 1</button>
          <span id="ziv-title"></span>
          <div class="ziv-controls">
            <button id="ziv-rtl" class="ziv-btn" type="button"></button>
            <button id="ziv-spread" class="ziv-btn" type="button"></button>
            <button id="ziv-fit" class="ziv-btn" type="button"></button>
            <button id="ziv-play" class="ziv-btn" type="button"></button>
            <button id="ziv-download" class="ziv-btn icon-btn" type="button">⬇</button>
            <button id="ziv-fullscreen" class="ziv-btn icon-btn" type="button">⛶</button>
            <button id="ziv-help" class="ziv-btn icon-btn" type="button">?</button>
            <button id="ziv-close" class="ziv-btn icon-btn close-btn" type="button">✕</button>
          </div>
        </div>

        <div id="ziv-stage">
          <div id="ziv-inner">
            <img id="ziv-img1" class="ziv-img" draggable="false" />
            <img id="ziv-img2" class="ziv-img" draggable="false" />
          </div>
        </div>

        <div id="ziv-spinner"></div>
        <div id="ziv-error"></div>

        <button id="ziv-prev" class="ziv-nav ziv-chrome" type="button">‹</button>
        <button id="ziv-next" class="ziv-nav ziv-chrome" type="button">›</button>

        <div id="ziv-scrub-bubble"></div>
        <div id="ziv-bottombar" class="ziv-chrome">
          <div id="ziv-scrubber-wrap">
            <input id="ziv-scrubber" type="range" min="1" max="1" value="1" />
          </div>
          <div class="ziv-zoom-group">
            <button id="ziv-zoom-out" class="ziv-zoom-btn" type="button">−</button>
            <span id="ziv-zoom-label">100%</span>
            <button id="ziv-zoom-in" class="ziv-zoom-btn" type="button">+</button>
          </div>
        </div>

        <div id="ziv-jump-popover" class="ziv-popover">
          <form id="ziv-jump-form">
            <label id="ziv-jump-label" for="ziv-jump-input"></label>
            <input id="ziv-jump-input" type="number" min="1" step="1" />
            <button id="ziv-jump-submit" class="ziv-btn active" type="submit"></button>
          </form>
        </div>

        <div id="ziv-help-popover" class="ziv-popover">
          <h3 id="ziv-help-heading"></h3>
          <div id="ziv-help-body"></div>
        </div>
      </div>
    `;
    document.body.appendChild(hostEl);

    const q = (sel) => shadow.querySelector(sel);
    els = {
      overlay: q("#ziv-overlay"),
      counter: q("#ziv-counter"),
      title: q("#ziv-title"),
      rtlBtn: q("#ziv-rtl"),
      spreadBtn: q("#ziv-spread"),
      fitBtn: q("#ziv-fit"),
      playBtn: q("#ziv-play"),
      downloadBtn: q("#ziv-download"),
      fullscreenBtn: q("#ziv-fullscreen"),
      helpBtn: q("#ziv-help"),
      closeBtn: q("#ziv-close"),
      stage: q("#ziv-stage"),
      inner: q("#ziv-inner"),
      img1: q("#ziv-img1"),
      img2: q("#ziv-img2"),
      spinner: q("#ziv-spinner"),
      errorBanner: q("#ziv-error"),
      prevBtn: q("#ziv-prev"),
      nextBtn: q("#ziv-next"),
      scrubberWrap: q("#ziv-scrubber-wrap"),
      scrubber: q("#ziv-scrubber"),
      scrubBubble: q("#ziv-scrub-bubble"),
      zoomOutBtn: q("#ziv-zoom-out"),
      zoomInBtn: q("#ziv-zoom-in"),
      zoomLabel: q("#ziv-zoom-label"),
      jumpPopover: q("#ziv-jump-popover"),
      jumpForm: q("#ziv-jump-form"),
      jumpLabel: q("#ziv-jump-label"),
      jumpInput: q("#ziv-jump-input"),
      jumpSubmit: q("#ziv-jump-submit"),
      helpPopover: q("#ziv-help-popover"),
      helpHeading: q("#ziv-help-heading"),
      helpBody: q("#ziv-help-body"),
    };

    els.closeBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      closeLightbox();
    });
    els.counter.addEventListener("click", (ev) => {
      ev.stopPropagation();
      toggleJump();
    });
    els.rtlBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      state.rtl = !state.rtl;
      writeStorage(STORAGE_KEYS.rtl, state.rtl);
      updateDirectionUI();
      bumpHud();
    });
    els.spreadBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      state.spread = !state.spread;
      writeStorage(STORAGE_KEYS.spread, state.spread);
      updateSpreadUI();
      goTo(state.index);
      bumpHud();
    });
    els.fitBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const idx = FIT_MODES.indexOf(state.fitMode);
      state.fitMode = FIT_MODES[(idx + 1) % FIT_MODES.length];
      writeStorage(STORAGE_KEYS.fit, state.fitMode);
      resetZoom();
      applyFitClass();
      bumpHud();
    });
    els.playBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      toggleSlideshow();
      bumpHud();
    });
    els.downloadBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      downloadCurrentImage();
      bumpHud();
    });
    els.fullscreenBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      toggleFullscreen();
      bumpHud();
    });
    els.helpBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      toggleHelp();
    });
    els.prevBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      stepByVisualSide("left");
      bumpHud();
    });
    els.nextBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      stepByVisualSide("right");
      bumpHud();
    });
    els.zoomOutBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      setZoom(state.zoom - 0.35);
      bumpHud();
    });
    els.zoomInBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      setZoom(state.zoom + 0.35);
      bumpHud();
    });
    els.zoomLabel.addEventListener("click", (ev) => {
      ev.stopPropagation();
      resetZoom();
      bumpHud();
    });

    els.jumpForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const num = parseInt(els.jumpInput.value, 10);
      if (Number.isFinite(num) && num >= 1 && num <= state.items.length) {
        toggleJump(false);
        goTo(num - 1);
      }
    });

    els.scrubber.addEventListener("input", () => {
      state.scrubbing = true;
      const val = parseInt(els.scrubber.value, 10);
      const item = state.items[val - 1];
      els.scrubBubble.textContent = `${val} / ${state.items.length}${item && item.title ? ` — ${item.title}` : ""}`;
      els.scrubBubble.style.display = "block";
      bumpHud();
    });
    els.scrubber.addEventListener("change", () => {
      state.scrubbing = false;
      els.scrubBubble.style.display = "none";
      const val = parseInt(els.scrubber.value, 10);
      if (Number.isFinite(val) && val >= 1 && val <= state.items.length) {
        goTo(val - 1);
      }
      bumpHud();
    });

    function isChromeEvent(ev) {
      const path = typeof ev.composedPath === "function" ? ev.composedPath() : [ev.target];
      for (const node of path) {
        if (!node) continue;
        const id = node.id || "";
        if (
          id === "ziv-topbar" ||
          id === "ziv-bottombar" ||
          id === "ziv-prev" ||
          id === "ziv-next" ||
          id === "ziv-jump-popover" ||
          id === "ziv-help-popover"
        ) {
          return true;
        }
      }
      return false;
    }

    function isScrollableStageMode() {
      return (
        (state.fitMode === "fit_width" || state.fitMode === "original") &&
        state.zoom <= 1.001
      );
    }

    function handleStageTap(clientX, clientY) {
      if (state.helpOpen) {
        toggleHelp(false);
        return;
      }
      if (state.jumpOpen) {
        toggleJump(false);
        return;
      }
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;

      // Only top or bottom screen zones toggle toolbar visibility
      if (clientY < h * 0.22 || clientY > h * 0.78) {
        if (state.hudVisible) {
          setHudVisible(false);
          if (hudTimer) {
            clearTimeout(hudTimer);
            hudTimer = null;
          }
        } else {
          bumpHud();
        }
        return;
      }

      if (state.zoom > 1.05) {
        return;
      }

      // Left / right zones turn pages silently without popping up the toolbar
      if (clientX < w * 0.28) {
        stepByVisualSide("left");
      } else if (clientX > w * 0.72) {
        stepByVisualSide("right");
      } else if (state.hudVisible) {
        setHudVisible(false);
        if (hudTimer) {
          clearTimeout(hudTimer);
          hudTimer = null;
        }
      }
    }

    // Pan dragging when zoomed > 1x (desktop mouse)
    els.stage.addEventListener("mousedown", (ev) => {
      if (ev.button !== 0 || state.zoom <= 1.001) {
        return;
      }
      isDragging = true;
      didDragMove = false;
      dragStartX = ev.clientX;
      dragStartY = ev.clientY;
      dragOriginX = state.panX;
      dragOriginY = state.panY;
      els.stage.classList.add("dragging");
      ev.preventDefault();
    });

    // Double-click toggle zoom (1x <-> 2.5x) on desktop mouse
    els.stage.addEventListener("dblclick", (ev) => {
      if (Date.now() < suppressClickUntil) {
        return;
      }
      ev.stopPropagation();
      toggleDoubleTapZoom(ev.clientX, ev.clientY);
    });

    // Single click zones on desktop mouse
    els.stage.addEventListener("click", (ev) => {
      if (Date.now() < suppressClickUntil) {
        return;
      }
      if (didDragMove) {
        didDragMove = false;
        return;
      }
      handleStageTap(ev.clientX, ev.clientY);
    });

    // Mouse wheel zoom (Ctrl/Meta + wheel always zooms; plain wheel zooms when not scrolling)
    els.stage.addEventListener(
      "wheel",
      (ev) => {
        if (!state.open) {
          return;
        }
        const scrollable =
          (state.fitMode === "fit_width" || state.fitMode === "original") &&
          !ev.ctrlKey &&
          !ev.metaKey;
        if (scrollable) {
          return;
        }
        ev.preventDefault();
        const factor = ev.deltaY < 0 ? 0.22 : -0.22;
        setZoom(state.zoom + factor);
      },
      { passive: false }
    );

    // Touch gestures: swipe page turn (no HUD popup), double-tap zoom (1x <-> 2.5x),
    // single-finger drag-to-pan when zoomed, 2-finger pinch zoom, and top/bottom HUD tap
    els.overlay.addEventListener(
      "touchstart",
      (ev) => {
        if (isChromeEvent(ev)) {
          return;
        }
        if (ev.touches.length === 2) {
          if (singleTapTimer) {
            clearTimeout(singleTapTimer);
            singleTapTimer = null;
          }
          pinchActive = true;
          touchTracking = false;
          touchPanning = false;
          pinchStartDist = Math.hypot(
            ev.touches[1].clientX - ev.touches[0].clientX,
            ev.touches[1].clientY - ev.touches[0].clientY
          );
          pinchStartZoom = state.zoom;
          return;
        }
        if (ev.touches.length !== 1) {
          touchTracking = false;
          touchPanning = false;
          return;
        }
        pinchActive = false;
        touchTracking = true;
        touchMoved = false;
        touchStartX = ev.touches[0].clientX;
        touchStartY = ev.touches[0].clientY;
        if (state.zoom > 1.001) {
          touchPanning = true;
          touchPanOriginX = state.panX;
          touchPanOriginY = state.panY;
        } else {
          touchPanning = false;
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
        if (pinchActive && ev.touches.length === 2) {
          ev.preventDefault();
          const dist = Math.hypot(
            ev.touches[1].clientX - ev.touches[0].clientX,
            ev.touches[1].clientY - ev.touches[0].clientY
          );
          if (pinchStartDist > 0) {
            setZoom(pinchStartZoom * (dist / pinchStartDist));
          }
          return;
        }
        if (touchPanning && ev.touches.length === 1 && state.zoom > 1.001) {
          ev.preventDefault();
          const dx = ev.touches[0].clientX - touchStartX;
          const dy = ev.touches[0].clientY - touchStartY;
          if (Math.hypot(dx, dy) > 5) {
            touchMoved = true;
          }
          state.panX = touchPanOriginX + dx;
          state.panY = touchPanOriginY + dy;
          clampPan();
          applyZoomTransform();
          return;
        }
        if (touchTracking && ev.touches.length === 1) {
          const dx = ev.touches[0].clientX - touchStartX;
          const dy = ev.touches[0].clientY - touchStartY;
          if (Math.hypot(dx, dy) > 10) {
            touchMoved = true;
          }
          if (!isScrollableStageMode()) {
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
        if (pinchActive) {
          if (ev.touches && ev.touches.length < 2) {
            pinchActive = false;
            suppressClickUntil = Date.now() + 450;
          }
          return;
        }
        if (!touchTracking || ev.changedTouches.length !== 1) {
          touchTracking = false;
          touchPanning = false;
          return;
        }
        touchTracking = false;
        const wasPanning = touchPanning;
        touchPanning = false;
        suppressClickUntil = Date.now() + 450;

        const endX = ev.changedTouches[0].clientX;
        const endY = ev.changedTouches[0].clientY;
        const dx = endX - touchStartX;
        const dy = endY - touchStartY;

        // If user was dragging a zoomed image, end pan cleanly
        if (wasPanning && touchMoved) {
          return;
        }

        // Horizontal swipe turns page silently (no HUD popup)
        if (
          state.zoom <= 1.05 &&
          Math.abs(dx) >= SWIPE_THRESHOLD_PX &&
          Math.abs(dx) > Math.abs(dy) * 1.25
        ) {
          if (singleTapTimer) {
            clearTimeout(singleTapTimer);
            singleTapTimer = null;
          }
          lastTapTime = 0;
          if (dx < 0) {
            stepByVisualSide("right");
          } else {
            stepByVisualSide("left");
          }
          return;
        }

        // Single vs double tap detection
        if (Math.abs(dx) < 12 && Math.abs(dy) < 12 && !touchMoved) {
          const now = Date.now();
          if (
            now - lastTapTime < 300 &&
            Math.hypot(endX - lastTapX, endY - lastTapY) < 40
          ) {
            if (singleTapTimer) {
              clearTimeout(singleTapTimer);
              singleTapTimer = null;
            }
            lastTapTime = 0;
            toggleDoubleTapZoom(endX, endY);
          } else {
            lastTapTime = now;
            lastTapX = endX;
            lastTapY = endY;
            if (singleTapTimer) {
              clearTimeout(singleTapTimer);
            }
            singleTapTimer = setTimeout(() => {
              singleTapTimer = null;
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
        touchTracking = false;
        touchPanning = false;
        pinchActive = false;
      },
      { passive: true }
    );

    applyLocalizedUI();
    applyFitClass();
  }

  function openLightbox({ hass, items, startIndex, initialUrl }) {
    ensureOverlay();
    state.hass = hass;
    state.items = items;
    state.index = startIndex;
    state.urlCache = new Map();
    state.sizeCache = new Map();
    state.currentUrl = initialUrl || null;
    if (initialUrl && items[startIndex]) {
      state.urlCache.set(items[startIndex].media_content_id, Promise.resolve(initialUrl));
    }
    state.open = true;

    applyLocalizedUI();
    applyFitClass();
    lockBackgroundScroll();
    hostEl.style.display = "block";
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("mousemove", handleMouseMove, true);
    window.addEventListener("mouseup", handleMouseUp, true);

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

    syncBackendConfig(hass);
    bumpHud();
    goTo(startIndex);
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
        syncBackendConfig(panel.hass, false);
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

      const children =
        currentItem && Array.isArray(currentItem.children)
          ? currentItem.children.filter(isImageItem)
          : [];

      const clickedTitle = detail.dialogParams.title;

      let items = children;
      let startIndex = -1;

      if (items.length > 0) {
        let decodedPath = "";
        try {
          decodedPath = decodeURIComponent(
            new URL(sourceUrl, window.location.origin).pathname
          );
        } catch {
          decodedPath = "";
        }
        if (decodedPath) {
          startIndex = items.findIndex((item) => {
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
          startIndex = items.findIndex((item) => item.title === clickedTitle);
        }
        if (startIndex === -1) {
          startIndex = 0;
        }
      } else {
        items = [
          {
            media_content_id: sourceUrl,
            title: clickedTitle || "",
            media_content_type: detail.dialogParams.sourceType,
            can_play: true,
          },
        ];
        startIndex = 0;
      }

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
    const hass = findGlobalHass();
    if (hass) {
      syncBackendConfig(hass, true);
    }
  });

  bootstrapBackendConfig();
})();
