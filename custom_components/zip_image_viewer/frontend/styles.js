/**
 * Shadow DOM CSS stylesheet for Zip Image Viewer Lightbox.
 */

export const LIGHTBOX_STYLES = `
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
  .ziv-btn-svg {
    width: 16px;
    height: 16px;
    display: block;
    pointer-events: none;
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
  #ziv-overlay.mode-scroll #ziv-stage {
    overflow-y: auto;
    overflow-x: auto;
    align-items: flex-start;
    justify-content: flex-start;
    flex-direction: column;
    touch-action: pan-y pinch-zoom;
    -webkit-overflow-scrolling: touch;
  }
  #ziv-overlay.mode-scroll #ziv-inner {
    display: none;
  }
  #ziv-overlay.mode-scroll .ziv-nav {
    display: none !important;
  }
  #ziv-scroll-list {
    display: none;
    flex-direction: column;
    align-items: center;
    width: 100%;
    padding: 58px 0 66px;
    gap: 6px;
  }
  #ziv-overlay.mode-scroll #ziv-scroll-list {
    display: flex;
  }
  .ziv-scroll-item {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    min-height: 55vh;
  }
  .ziv-scroll-item.loaded {
    min-height: 0;
  }
  .ziv-scroll-placeholder {
    position: absolute;
    padding: 6px 14px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.08);
    color: rgba(248, 250, 252, 0.55);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    pointer-events: none;
  }
  .ziv-scroll-item.loaded .ziv-scroll-placeholder {
    display: none;
  }
  .ziv-scroll-item.error .ziv-scroll-placeholder {
    background: rgba(127, 29, 29, 0.75);
    color: #fef2f2;
  }
  .ziv-scroll-img {
    display: block;
    pointer-events: auto;
    -webkit-user-drag: none;
    border-radius: 2px;
  }
  #ziv-overlay.mode-scroll.fit-contain .ziv-scroll-img {
    max-width: 96vw;
    width: auto;
    height: auto;
  }
  #ziv-overlay.mode-scroll.fit-fit_width .ziv-scroll-img {
    width: 96vw;
    max-width: 96vw;
    height: auto;
  }
  #ziv-overlay.mode-scroll.fit-fit_height .ziv-scroll-img {
    max-height: calc(100vh - 88px);
    max-width: 96vw;
    width: auto;
    height: auto;
  }
  #ziv-overlay.mode-scroll.fit-original .ziv-scroll-img {
    max-width: none;
    max-height: none;
    width: auto;
    height: auto;
  }
  #ziv-overlay.mode-scroll.scroll-zoomed .ziv-scroll-img {
    width: calc(96vw * var(--ziv-scroll-zoom, 1));
    max-width: none;
    max-height: none;
    height: auto;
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
`;
