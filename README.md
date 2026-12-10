# SnapLoop — Screen Snipper & Auto-Click Capture (Chrome Extension)

**SnapLoop** (`v1.0.0`) is a Google Chrome Manifest V3 extension inspired by the Windows 11 Snipping Tool that lets you capture **Rectangle coordinates**, the **Current Chrome Window/Tab**, or the **Full Screen**, and automate multi-step **Click + Screenshot Loops** with one-click export to **PDF**, **PNG**, or **JPG**.

---

## Features

- **3 Snipping Capture Modes**
  - **Rectangle**: Drag-select a region visually right on the webpage (`Select on Page`) or enter exact `X`, `Y`, `Width`, `Height` pixel coordinates (`Preview` flashes the region on-page).
  - **Window (Current Tab)**: Instantaneous full-DPI capture of the active Google Chrome tab viewport with zero prompts.
  - **Full Screen**: Captures your entire monitor/desktop display. Grant screen access once at the start of a loop and SnapLoop reuses the live stream across every iteration hands-free.
- **Automated Click & Capture Loop**
  - Set **Loop Count** (`1`–`999` iterations, or quick `3×`, `5×`, `10×`, `25×` presets).
  - Pick exact **Button Click Coordinates (`Click X`, `Click Y`)** interactively using the on-page bullseye picker (`Pick Target`) or enter coordinates manually (`Test` previews the bullseye marker).
  - Choose step sequence: **Click Button → Wait → Capture Screenshot** or **Capture Screenshot → Click Button → Wait** with configurable wait delay (`ms`).
  - Live progress bar, **Stop** control, and real-time captured thumbnail gallery.
- **Flexible Export Formats (`PDF`, `PNG`, `JPG`)**
  - **PDF**: Automatically assembles single snapshots or entire loop batches into a crisp **multi-page PDF document** (zero external dependencies).
  - **PNG**: Lossless `.png` image downloads.
  - **JPG**: Compact high-quality `.jpg` downloads.
  - Auto-save upon completion or re-export captured frames in any format from the session gallery.

---

## How to Load / Upload in Latest Google Chrome

### Option A — Drag & Drop Versioned `.zip` Package
1. Open Google Chrome and navigate to `chrome://extensions/`.
2. Toggle **Developer mode** ON (top-right corner).
3. Drag and drop **`dist/snaploop-chrome-extension-v1.0.0.zip`** directly onto the `chrome://extensions/` page.
4. Pin **SnapLoop** from the Extensions puzzle menu in Chrome's toolbar and click it to open the SnapLoop Side Panel.

*(Note: `dist/snaploop-chrome-extension-v1.0.0.zip` has `manifest.json` at the archive root, so it is also ready for direct upload to the Chrome Web Store Developer Dashboard.)*

### Option B — Load Unpacked Folder
1. Open `chrome://extensions/` and enable **Developer mode**.
2. Click **Load unpacked**.
3. Select the **`extension`** folder inside this repository (`snaploop-chrome-extension/extension`).

---

## Packaging Script

Run `scripts/package-extension.ps1` to generate a versioned archive in `dist/` whose filename automatically matches `"version"` in `extension/manifest.json`:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\package-extension.ps1
```

Output:
- `dist/snaploop-chrome-extension-v1.0.0.zip`

---

## Project Structure

```text
snaploop-chrome-extension/
├── dist/
│   └── snaploop-chrome-extension-v1.0.0.zip   # Upload-ready Chrome extension archive
├── extension/                                 # Unpacked Manifest V3 Chrome extension
│   ├── icons/                                 # 16, 32, 48, 128 px extension icons
│   ├── lib/
│   │   └── pdf-builder.js                     # Zero-dependency multi-page PDF 1.4 generator
│   ├── background.js                          # MV3 service worker & sidePanel activation
│   ├── content.js                             # Shadow-DOM rectangle snipper, bullseye picker & clicker
│   ├── manifest.json                          # Canonical extension manifest (v1.0.0)
│   ├── sidepanel.css                          # Snipping-Tool-inspired dark UI styles
│   ├── sidepanel.html                         # Main SnapLoop studio interface
│   └── sidepanel.js                           # Capture engine, loop controller & exporters
├── scripts/
│   └── package-extension.ps1                  # Version-driven ZIP packager (POSIX paths)
├── AGENTS.md
└── README.md
```
