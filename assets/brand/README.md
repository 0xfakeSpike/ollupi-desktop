# Ollupi Brand & Wolf Mascot Assets (Single Source of Truth)

This directory is the canonical asset source shared across **Ollupi Desktop**, **Ollupi iOS**, and **Ollupi Docs**.

## Layout

| Path | Purpose | Consumers |
| --- | --- | --- |
| `Ollupi.icns` | macOS app bundle icon (Dusk Wolf sticker, HIG `824/1024` inset squircle) | Desktop `electron-builder.yml` |
| `app-icon*.svg`, `favicon.svg`, `mark*.svg` | Canonical vector icons & marks (Light / Dusk / Dark / Tinted) | Docs (`docs/public/logo/`), iOS (`sync-brand.mjs`), Web |
| `png/app-icon-*.png`, `png/mark-*.png`, `png/favicon-*.png` | Pre-rendered PNG exports | Desktop Dock (`src/main/appIcon.ts`), iOS `DuskEmblem` |
| `poses/` | Vector resting/activity wolf poses (`wolf-*.svg`) | Desktop & iOS (`Wolf-rest`) |

> Note: The animated 3D Dusk Wolf companion and breakout entrance are 100% pure TypeScript (`apps/desktop/src/renderer/src/views/common/wolf/wolfEngine.ts`) — zero video or sprite assets required.
