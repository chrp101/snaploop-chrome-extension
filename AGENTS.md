# Project Packaging & Versioning Rules

- All packaged Chrome extension archives in `dist/` MUST include the version number in the filename using the `-v<version>` suffix: `snaploop-chrome-extension-v<major>.<minor>.<patch>.zip` (for example, `snaploop-chrome-extension-v1.0.0.zip`).
- Never output unversioned package filenames (e.g., avoid `snaploop-chrome-extension.zip`).
- `scripts/package-extension.ps1` reads `"version"` automatically from `extension/manifest.json` so every packaged `.zip` filename always matches the canonical extension version.
