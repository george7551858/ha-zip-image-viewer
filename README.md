# Zip Image Viewer

[![version](https://img.shields.io/badge/version-1.0.1-blue)](custom_components/zip_image_viewer/manifest.json)
[![Home Assistant](https://img.shields.io/badge/Home%20Assistant-2024.8%2B-41BDF5)](https://www.home-assistant.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**English** | [繁體中文](#繁體中文)

A polished Home Assistant media source integration for browsing local image folders and comic/image archives (**CBZ / ZIP / CBR / RAR / CBT / TAR**) with a pro-grade Shadow DOM lightbox reader, WebP thumbnail caching, full UI configuration, diagnostics, repairs, and 8-language localization.

## Features

- **Archive & Image Formats**: Browse `.cbz`, `.zip`, `.cbr`, `.rar` (requires `unrar`, `unar`, `7z`, or `7zz` on the host), `.cbt`, and `.tar` archives containing `.jpg`, `.jpeg`, `.png`, `.webp`, `.gif`, `.bmp`, or `.avif` images.
- **Full UI Configuration (Config / Options / Reconfigure Flow)**:
  - Setup wizard and Reconfigure flow
  - 5-option settings menu: Add / Edit / Remove Folder, Display & Reading Settings, Performance & Cache Settings
  - One-time automatic import from legacy `configuration.yaml` without overwriting later UI changes
- **Smart WebP Thumbnails & ETag Caching**: Bounded LRU WebP thumbnail endpoint (`/api/zip_image_viewer/thumb/...`) with `If-None-Match` / `304` caching for fast browsing while always serving full-resolution originals in the lightbox (`/api/zip_image_viewer/item/...`).
- **Pro Multi-Language Lightbox Reader (Shadow DOM)**:
  - Reading direction toggle (`R`: LTR / RTL manga mode)
  - Single / double-page spread (`D`, automatically keeps wide landscape spreads solo)
  - 4 fit modes (`W`: Fit screen / Fit width for webtoon scrolling / Fit height / Original 1:1)
  - Zoom & drag-to-pan (`+` / `-` / `0`, scroll wheel zoom, double-click 2.5×)
  - Interactive bottom page scrubber, quick page jump (`G`), slideshow (`P`), fullscreen (`F`), download original image, and keyboard shortcuts overlay (`?`)
- **Native Brand Icons, Entities, Diagnostics & Repairs**: High-DPI light/dark brand icons, diagnostic sensors (`configured_folders`, `cached_archives`, `cached_thumbnails`), action buttons (`clear_cache`, `rescan_folders`), redacted diagnostics export, and localized Repair notifications for missing folders or missing RAR tools.
- **8 Languages**: English, Traditional Chinese (`zh-Hant`), Simplified Chinese (`zh-Hans`), Japanese (`ja`), Korean (`ko`), German (`de`), French (`fr`), and Spanish (`es`).

## Installation

### Option 1: HACS (Custom Repository)
1. Open **HACS** in Home Assistant.
2. Click the menu icon (top right) → **Custom repositories**.
3. Add `https://github.com/george7551858/ha-zip-image-viewer` with category **Integration**.
4. Search for and install **Zip Image Viewer**, then restart Home Assistant.

### Option 2: Manual Installation
1. Copy `custom_components/zip_image_viewer` into your Home Assistant `custom_components/` directory.
2. Restart Home Assistant.

### Configuration
Go to **Settings → Devices & Services → Add Integration → Zip Image Viewer** (existing `configuration.yaml` blocks are automatically imported once).

### Optional: RAR/CBR Extraction Tools
- macOS (Homebrew): `brew install unar` or `brew install sevenzip`
- Debian / Ubuntu: `sudo apt install unar` or `sudo apt install p7zip-full`

## Services (Actions)
- `zip_image_viewer.clear_cache`: Clears all cached archive listings, folder covers, and WebP thumbnails.
- `zip_image_viewer.rescan_folders`: Clears all caches and re-verifies accessibility of all configured folders and repair issues.

---

<a id="繁體中文"></a>

## 繁體中文

Home Assistant 的本地圖片與漫畫壓縮檔瀏覽整合，支援直接瀏覽 **CBZ / ZIP / CBR / RAR / CBT / TAR** 壓縮檔內的圖片，並提供專業級燈箱閱讀器、WebP 縮圖快取、完整 UI 設定頁與 8 國語言支援。

### 主要功能

- **多格式壓縮檔支援**：直接瀏覽 `.cbz`、`.zip`、`.cbr`、`.rar`（需系統安裝 `unrar`、`unar`、`7z` 或 `7zz`）、`.cbt`、`.tar` 內的圖片，支援 `.jpg` / `.jpeg` / `.png` / `.webp` / `.gif` / `.bmp` / `.avif`。
- **完整圖形化設定介面（UI Config / Options Flow）**：
  - 首次安裝精靈與重新設定（Reconfigure）
  - 5 大管理選單：新增資料夾、編輯資料夾、移除資料夾、顯示與閱讀設定、效能與快取設定
  - 自動從舊版 `configuration.yaml` 單次匯入，不會覆蓋後續 UI 調整
- **智慧 WebP 縮圖與 ETag 快取**：瀏覽列表自動產生輕量 WebP 縮圖，支援 `If-None-Match` / `304`，燈箱檢視永遠載入原圖。
- **專業級多語系燈箱閱讀器（Shadow DOM）**：
  - 閱讀方向切換（`R`：左→右 / 右→左漫畫）
  - 單頁／雙頁跨頁（`D`，自動偵測橫幅跨頁並獨立顯示）
  - 貼合模式切換（`W`：自動 / 適寬長條條漫 / 適高 / 1:1）
  - 縮放與拖曳平移（`+` / `-` / `0`、滾輪縮放、雙擊 2.5×）
  - 底部進度條拖曳跳頁、點擊頁碼快速跳轉（`G`）、自動幻燈片（`P`）、全螢幕（`F`）、下載原圖、快捷鍵說明（`?`）
- **原生整合品牌圖示、診斷感測器與維修提示**：提供亮／暗雙色高解析度品牌圖示、資料夾/快取診斷感測器、清除快取與重新掃描按鈕，以及路徑遺失或缺少 RAR 工具時的 Repairs 通知。
- **8 國語言完整翻譯**：English、繁體中文、简体中文、日本語、한국어、Deutsch、Français、Español。

### 安裝方式

#### 方式一：透過 HACS（自訂儲存庫）
1. 在 Home Assistant 中開啟 **HACS**。
2. 點擊右上角選單 → **自訂儲存庫（Custom repositories）**。
3. 輸入儲存庫網址：`https://github.com/george7551858/ha-zip-image-viewer`，類別選擇 **整合（Integration）**。
4. 搜尋並安裝 **Zip Image Viewer**，完成後重新啟動 Home Assistant。

#### 方式二：手動安裝
1. 將 `custom_components/zip_image_viewer` 複製至 Home Assistant 設定目錄下的 `custom_components/zip_image_viewer/`。
2. 重新啟動 Home Assistant。

### 設定
前往 **設定 → 裝置與服務 → 新增整合 → Zip Image Viewer** 即可透過 UI 設定（若已有舊版 `configuration.yaml` 設定，將自動匯入一次）。

### 選用：安裝 RAR/CBR 解壓縮工具
- macOS (Homebrew)：`brew install unar` 或 `brew install sevenzip`
- Debian / Ubuntu：`sudo apt install unar` 或 `sudo apt install p7zip-full`

### 服務（Actions）
- `zip_image_viewer.clear_cache`：清除所有壓縮檔索引、封面與 WebP 縮圖快取。
- `zip_image_viewer.rescan_folders`：清除快取並重新檢查所有資料夾狀態與維修通知。
