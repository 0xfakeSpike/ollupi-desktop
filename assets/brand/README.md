# Ollupi Brand & Wolf Mascot Assets (Single Source of Truth)

This directory is the canonical asset source shared across **Ollupi Desktop**, **Ollupi iOS**, and **Ollupi Docs**.

## Layout

| Path | Purpose | Consumers |
| --- | --- | --- |
| `Ollupi.icns` | macOS app bundle icon (Dusk Wolf sticker, HIG `824/1024` inset squircle) | Desktop `electron-builder.yml` |
| `app-icon*.svg`, `favicon.svg`, `mark*.svg` | Canonical vector icons & marks (Light / Dusk / Dark / Tinted) | Docs (`docs/public/logo/`), iOS (`sync-brand.mjs`), Web |
| `png/app-icon-*.png`, `png/mark-*.png`, `png/favicon-*.png` | Pre-rendered PNG exports | Desktop Dock (`src/main/appIcon.ts`), iOS `DuskEmblem` |

> Note: The animated 3D Dusk Wolf companion, empty-state poses, and breakout entrance are 100% pure TypeScript (`apps/desktop/src/renderer/src/views/common/wolf/`) — zero video or static pose SVG assets required.
