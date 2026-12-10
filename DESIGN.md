# DESIGN.md - Yuklari Design Direction

## Design Read
Reading this as: Multi-discipline outdoor endurance utility web application (Road Running, Trail Running, and Mountain Trekking) for Indonesian runners and hikers, in a high-contrast GPS-watch telemetry and topographic scope visual language, dial ENERGY 2 / RHYTHM 2 / MOTION 2.

## Three Dials
- **ENERGY: 2 (Balanced)** - High-contrast telemetry clarity inspired by outdoor GPS sport watches and vector GPX scopes, without decorative agency theatrics.
- **RHYTHM: 2 (Consistent with purposeful variation)** - Shared navigation frame, while every tool workspace adapts its internal layout to the primary decision of that tool (filterable vector scope cards for Database GPX, interactive canvas + waypoint table for Buat Rute Lari, live split timer for Coach Trackmaster, checkpoint cut-off matrix for Race Master).
- **MOTION: 2 (Scroll-reveal, contour parallax & transitions)** - Play-once `IntersectionObserver` scroll-reveal on sections, route cards, and tool panels, paired with GPU `translate3d` topographic contour parallax and a 2.5px top scroll progress bar across desktop and mobile (respecting `prefers-reduced-motion: reduce`), with zero endless loops.

## Palette & Written Reasons (R-01, R-21, R-25, R-29, R-31)
Core palette uses 2 core neutrals (Midnight Navy, Technical Slate) + 1 deliberate accent (Electric Lime) in a **fixed Dark Mode** per explicit instruction from the product owner:

1. **Midnight Navy Canvas (`#070A12` canvas, `#0D111D` rail, `#111625` card, `#090C15` scope inset)**
   - *Reason:* Matches the user's reference screenshots, eliminates white-screen glare during pre-dawn runs and night trail/trek briefings, and provides >14:1 contrast for electric lime GPX polylines.
2. **Technical Slate Borders & Secondary Ink (`#647494` control border; `#A8B5CF` secondary ink; `#90A0C0` muted labels)**
   - *Reason:* Tested via WCAG formula to guarantee >=3.8:1 non-text boundary contrast on all inputs/buttons and >=6.8:1 to >=8.7:1 text contrast on dark cards.
3. **Electric Lime Accent (`#B8FF00` fill/stroke with `#070A12` button ink)**
   - *Reason:* Directly follows the user's reference screenshots where electric lime marks only the focal vector GPX path, active route title, and primary action button ("Unduh" / primary submit).
4. **Functional Telemetry Markers (`#22E5B6` start & elevation gain `+`, `#FF6B85` finish & elevation loss `-`, `#3554D1` active select option)**
   - *Reason:* Distinguishes route start vs. finish coordinates on loop/point-to-point tracks and positive vs. negative elevation changes, always paired with explicit `+`, `-`, `S`, and `F` text markers so color is never the sole indicator.

## Brand Mark, PWA App Icons & Asset Provenance (R-23)
- **Official YUKLARI Wing + Wordmark (`public/yuklari-logo-dark.png`) & Cropped PWA App Icons (`public/icons/*.png`)**
  - *Reason:* Supplied directly by the product owner and rendered unaltered in Dark Mode (white `YUK` + lime wing & `LARI`). Square installable PWA icons (`192x192`, `512x512`, `512x512` maskable with 58% safe-zone sizing, and `180x180` Apple touch icon) crop the official lime wing emblem centered on Midnight Navy `#070A12`.

## Typography & Written Reasons (R-06, R-31)
- **UI & Prose Typeface: `Plus Jakarta Sans` (400, 500, 600, 700)**
  - *Reason:* Designed with clean geometric proportions optimized for Indonesian word lengths and dense utility labels without falling back to generic AI defaults.
- **Telemetry & Numeric Typeface: `IBM Plex Mono` (500, 600)**
  - *Reason:* Used strictly for tabular numerical metrics (`km`, `+m`, `-m`, `min/km`, lap splits, coordinates, discipline tags `ROAD` / `TRAIL` / `TREK`) as seen in the reference GPX cards so digits align vertically across tables and pace calculators.

## Layout, Radius, Shadow & Motif Reasons (R-04, R-05, R-11, R-12, R-14, R-31)
- **Unified Top Website Header + 5x2 Top Workspace Tool Bar (R-04, R-05)**
  - *Reason:* Replaces a narrow scrolling left sidebar with a full-width `1240px` workspace topped by a balanced 5x2 tool bar on desktop (collapsing cleanly into an expandable `Ganti Alat (10)` panel on tablet/mobile), keeping all 10 tools visible without truncation and maintaining edge-to-edge alignment with `SiteHeader` and `SiteFooter`.
- **Minimalist Single-Band Site Footer (`SiteChrome.tsx`, R-05, R-24)**
  - *Reason:* Replaces a multi-column boilerplate footer with one compact horizontal strip pairing the `YUKLARI` logo, concise tagline, and direct `>=44px` navigation buttons to key tools and legal documents.
- **Deliberate Border Radius Scale (`6px` badges/tags, `8px` buttons/inputs/inset stats, `12px` outer route/tool panels)**
  - *Reason:* Preserves clear structural distinction between outer containers, interactive controls, and compact discipline tags instead of uniform pill shapes (R-11).
- **Flat Matte Surfaces; Shadow Reserved Only for Floating Modals & Open Dropdown Menus**
  - *Reason:* Keeps telemetry cards grounded on the canvas via crisp 1px borders while reserving elevation shadow (`0 18px 40px rgba(0,0,0,0.45)`) strictly for overlays that sit above the document flow (R-12).
- **Topographic Elevation Contour Backdrop & Scroll Motion (`public/contour-bg.svg`, `useScrollMotion.ts`, R-07, R-19, R-31)**
  - *Reason:* Requested by the product owner and directly grounded in Yuklari's trail running, mountain trekking, and GPX elevation domain; rendered as subtle `#647494` (`14%` max opacity) and Electric Lime (`5.5%` opacity) elevation contour rings over `#070A12` with smooth `translate3d` scroll parallax and play-once scroll-reveal across desktop and mobile.
- **Identity Motif: Topographic Vector Scope (`GPX SCOPE`)**
  - *Reason:* Repeated across Database GPX, Buat Rute Lari, Animasi Lari Studio, and Race Master elevation profiles: a dark telemetry frame plotting the route vector with explicit Start (`S`) and Finish (`F`) nodes and tabular `Jarak / Elev Gain / Elev Loss` cells.
- **User-Triggered Activity Flyover Canvas & Bespoke Vector Silhouettes (`Animasi Lari Studio`, R-04, R-19)**
  - *Reason:* While UI chrome uses `MOTION 2` play-once scroll-reveal and scroll-linked contour parallax (zero perpetual unprompted loops), the HTML5 `<canvas>` inside Animasi Lari renders bespoke geometric vector silhouettes (striding road runner, trail hiker with backpack & pole, pedaling cyclist, motorcycle, and 360-degree top-down vehicle, never emojis or stock icon fonts) strictly on explicit user playback or H.264 `.MP4` / `.WebM` video export.
