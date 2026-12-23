# AGENT.md — Zip Image Viewer Maintainer Guide

This document is the primary engineering and maintenance guide for **Zip Image Viewer** (`ha-zip-image-viewer`), a Home Assistant custom integration for browsing local image directories and comic/image archives (`CBZ/ZIP`, `CBR/RAR`, `CBT/TAR`) with a Shadow DOM lightbox reader.

---

## 1. Environment & Directory Sync

During local development, the Git repository and the live Home Assistant instance may reside in **two separate directories**:

| Purpose | Path |
| --- | --- |
| **Git Repository (Source of Truth)** | `<repo-root>/custom_components/zip_image_viewer` |
| **Live Home Assistant Component** | `<ha-config>/custom_components/zip_image_viewer` |

### Syncing Rules
- Always keep `custom_components/zip_image_viewer/` in sync between the Git repo and your local HA `custom_components/` directory before testing or committing (or symlink the HA directory to the repo's `custom_components/zip_image_viewer`).
- **When to restart Home Assistant**:
  - Any Python change (`__init__.py`, `const.py`, `media_source.py`, `config_flow.py`, `sensor.py`, `button.py`, `diagnostics.py`), `manifest.json`, `strings.json`, or `translations/*.json` requires a Home Assistant restart.
  - Pure JavaScript edits under `frontend/*.js` take effect on browser hard-refresh (because `frontend/` is mounted as a directory via `StaticPathConfig(..., cache_headers=False)`).

---

## 2. Architecture Overview

### Backend (`custom_components/zip_image_viewer/`)
- `__init__.py`: Singleton setup (`_async_ensure_global_setup`), HTTP views registration, directory-level static path mount (`FRONTEND_STATIC_URL` → `frontend/`), `add_extra_js_url`, WebSocket command `zip_image_viewer/get_config`, and services (`clear_cache`, `rescan_folders`).
- `const.py`: All domain constants, defaults, URL prefixes, and `FRONTEND_VERSION`.
- `media_source.py`: `ZipImageViewerManager`, `ZipImageViewerSource`, archive indexing/sorting, LRU caches, WebP thumbnail generator (`/api/zip_image_viewer/thumb/...`), and full-resolution streaming view (`/api/zip_image_viewer/item/...`).
- `config_flow.py`: Setup wizard, one-time YAML import, Reconfigure flow, and 5-option settings menu.
- `sensor.py` / `button.py` / `diagnostics.py`: Diagnostic entities, cache/rescan buttons, and redacted diagnostics export.
- `strings.json` & `translations/*.json`: 8-language backend UI strings.

### Frontend (`custom_components/zip_image_viewer/frontend/`)
Zero-build **native ES Modules** loaded directly by Home Assistant as `<script type="module" src="/zip_image_viewer/media-lightbox.js?v=...">`:

| Module | Responsibility |
| --- | --- |
| `media-lightbox.js` | Entrypoint, singleton guard, state container, 1P/2P/Scroll lifecycle, HA `show-dialog` & `location-changed` hooks |
| `constants.js` | `STORAGE_KEYS`, `VALID_SCOPES`, `FIT_MODES`, `VIEW_MODES`, zoom/swipe/timer thresholds, chrome IDs |
| `i18n.js` | 8-language dictionary (`en`, `zh-Hant`, `zh-Hans`, `ja`, `ko`, `de`, `fr`, `es`), shortcut rows, language resolver |
| `styles.js` | Shadow DOM CSS (HUD chrome, fit modes, vertical scroll strip, popovers, responsive mobile layout) |
| `template.js` | Brand & action inline SVGs, Shadow DOM HTML markup, element queries (`createHostOverlay`) |
| `media.js` | `localStorage` helpers, HA media browser context detection, WS config sync, URL/meta resolution & preloading |
| `viewport.js` | Zoom/pan math (`clampPan`, `applyZoomTransform`), scroll lock (`createScrollLock`), mobile back-button `popstate` guard (`createHistoryGuard`) |
| `scroll.js` | Continuous vertical scroll (webtoon) strip controller: lazy-loading (`IntersectionObserver` + sliding window) and active page tracking |
| `ui.js` | Localized UI updates, HUD auto-hide timer, slideshow timer, popovers, fullscreen, and single/dual-page download |
| `gestures.js` | Encapsulated mouse drag/wheel/click, touch pinch/pan/swipe/tap, and table-driven keyboard shortcut handler |

---

## 3. Coding Conventions & Pitfalls to Avoid

1. **No Frontend Build Step**:
   - Do **not** introduce npm packages, TypeScript, or bundlers for `frontend/`. Everything must run natively in modern browsers and HA WebViews.
2. **Keep `frontend/` Compatible with `tests/frontend/lightbox.test.mjs`**:
   - The Node test runner loads the module graph via `loadLightboxBundle()` without `--experimental-vm-modules`.
   - Use standard top-level named exports (`export const`, `export function`, `export async function`) and static named relative imports (`import { ... } from "./foo.js";`).
   - Avoid `export default`, `import * as`, or dynamic `import()` inside `frontend/`.
3. **8-Language Parity**:
   - Always update all 8 locales (`en`, `zh-Hant`, `zh-Hans`, `ja`, `ko`, `de`, `fr`, `es`) whenever adding or modifying UI strings in `frontend/i18n.js` or backend `strings.json` / `translations/*.json`.
4. **Shadow DOM & Icons**:
   - Keep all lightbox UI encapsulated inside `#ziv-lightbox-host` Shadow DOM.
   - Prefer crisp inline SVG icons over Unicode arrows/symbols that render inconsistently or look ambiguous across platforms.
   - Render dynamic text via `textContent` / DOM nodes rather than interpolated `innerHTML`.
5. **Storage Backward Compatibility**:
   - Never break existing users' `localStorage` values (e.g., `zip_image_viewer_lightbox_spread` accepts legacy `"true"`/`"false"` in addition to `"single" | "spread" | "scroll"`).
6. **Hassfest & JSON Key Sorting**:
   - Keep `manifest.json` keys sorted alphabetically (except `domain` and `name` first) per Home Assistant Hassfest rules.

---

## 4. Testing & CI Gates

CI (`.github/workflows/validate.yaml`) runs 4 jobs on every push and PR:
1. **Hassfest Validation** (`home-assistant/actions/hassfest`)
2. **HACS Validation** (`hacs/action`, category `integration`)
3. **Backend Pytest & Branch Coverage** (Python 3.14, **must meet `fail_under = 92`** branch coverage in `pyproject.toml`):
   ```bash
   pytest --cov=custom_components.zip_image_viewer --cov-report=term-missing
   ```
4. **Frontend Lightbox Tests** (Node 22):
   ```bash
   node --test tests/frontend/lightbox.test.mjs
   ```
   - *Local macOS note*: If `node` is not installed locally, verify ES module parsing, execution, and bundle output using macOS JavaScriptCore (`/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m`) and check Python syntax with `python -m py_compile`.

---

## 5. Git & HACS Release Checklist

### Commit Conventions
- Use Conventional Commits: `feat(...)`, `fix(...)`, `refactor(...)`, `test(...)`, `docs(...)`.
- Do **not** `git push` unless explicitly requested by the user.

### Publishing a New Release (Required for HACS Update Notifications)
Because this repository already has GitHub Releases (`v1.0.0`, `v1.0.1`), **HACS tracks GitHub Releases, not plain pushes to `main`**. Plain pushes to `main` will **not** notify existing HACS users.

To ship a release that triggers HA update notifications for HACS users:
1. Bump the version in **all 3 places** so they match the new tag (e.g., `1.1.0`):
   - `custom_components/zip_image_viewer/manifest.json` → `"version"`
   - `custom_components/zip_image_viewer/const.py` → `FRONTEND_VERSION`
   - `README.md` → version badge
2. Ensure your live Home Assistant `custom_components/zip_image_viewer` and repository files are in sync.
3. Verify all backend & frontend tests pass.
4. Push `main` to `origin` and create a **GitHub Release** with tag `v<version>` (e.g., `v1.1.0`) and release notes.
5. HACS will detect the new Release and surface an update notification in Home Assistant (**Settings → System → Updates**).
