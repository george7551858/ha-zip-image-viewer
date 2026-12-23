/**
 * Shadow DOM HTML template and element lookup for Zip Image Viewer Lightbox.
 */

import { LIGHTBOX_STYLES } from "./styles.js";

const BRAND_ICON_SVG = `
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
`;

const DOWNLOAD_ICON_SVG = `
  <svg class="ziv-btn-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 3v12"/>
    <path d="m7 10 5 5 5-5"/>
    <path d="M4 19h16"/>
  </svg>
`;

export function buildLightboxMarkup() {
  return `
    <style>${LIGHTBOX_STYLES}</style>
    <div id="ziv-overlay" class="fit-contain">
      <div id="ziv-topbar" class="ziv-chrome">
        <span id="ziv-brand-icon" title="Zip Image Viewer" aria-label="Zip Image Viewer">
          ${BRAND_ICON_SVG}
        </span>
        <button id="ziv-counter" type="button">1 / 1</button>
        <span id="ziv-title"></span>
        <div class="ziv-controls">
          <button id="ziv-rtl" class="ziv-btn" type="button"></button>
          <button id="ziv-spread" class="ziv-btn" type="button"></button>
          <button id="ziv-fit" class="ziv-btn" type="button"></button>
          <button id="ziv-play" class="ziv-btn" type="button"></button>
          <button id="ziv-download" class="ziv-btn icon-btn" type="button">${DOWNLOAD_ICON_SVG}</button>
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
        <div id="ziv-scroll-list"></div>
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
}

export function createHostOverlay() {
  const hostEl = document.createElement("div");
  hostEl.id = "ziv-lightbox-host";
  hostEl.style.cssText =
    "position:fixed;inset:0;z-index:99999;display:none;pointer-events:auto;";
  const shadow = hostEl.attachShadow({ mode: "open" });
  shadow.innerHTML = buildLightboxMarkup();
  document.body.appendChild(hostEl);

  const q = (sel) => shadow.querySelector(sel);
  const els = {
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
    scrollList: q("#ziv-scroll-list"),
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

  return { hostEl, shadow, els };
}
