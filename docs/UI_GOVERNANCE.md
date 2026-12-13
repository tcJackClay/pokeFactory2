# PokeFactory UI Visual Governance & Architecture Standard

> **Scope**: All UI layers, stylesheets (`bundle/starpoint-theme.css`), shell hooks (`bundle/starpoint-shell.js`), and custom gameplay modules (`bundle/coop-raid.js`, `bundle/iv-ev.js`, `bundle/rocket-market.js`, `bundle/daily-gym.js`, `bundle/activity-hub.js`, `bundle/abilities.js`, `bundle/held-items.js`, `bundle/mega-gear.js`, `bundle/natures-mints.js`, `bundle/rocket-quota.js`) in `pokecatch-online`.
> **Verification Gate**: `node tools/audit-ui.mjs --strict` (Required: **Score >= 95/100** and **P0 = 0**).

---

## 1. Visual Constitution: 90 / 8 / 2 Low-Saturation Matte Tactical Palette

PokeFactory adopts the compact 9:16 portrait ergonomics and tactile bevel hierarchy of `web-starpoint`, **without** its high-saturation candy palette. Every surface follows a strict **90 / 8 / 2** visual budget:

- **90% Matte Charcoal & Slate Neutrals** (canvas, shell, panels, cards, borders):
  - Outer frame (`--wf-bg-outer`): `#0d0f14`
  - Shell gradient (`--wf-bg-shell-top` -> `--wf-bg-shell-bot`): `#151821` -> `#10131b`
  - Primary panel (`--wf-bg-panel`): `#1a1f2a`
  - Secondary card (`--wf-bg-card`): `#212734`
  - Elevated / hover surface (`--wf-bg-elev`): `#283040`
  - Borders (`--wf-border-panel` / `--wf-border-card`): `#2c3342` / `#353e50`
  - Text (`--wf-ink` / `--wf-ink-muted` / `--wf-ink-dim`): `#dce2ec` / `#8b95a7` / `#677285`
- **8% Muted Slate-Steel Primary Accent** (active dock tab, active segment, progress bar, modal header):
  - `--wf-accent`: `#5a7d9a` (HSL `207° / 26% / 48%`)
  - `--wf-accent-bright`: `#6c8fad` (HSL `209° / 29% / 55%`)
  - `--wf-accent-dark`: `#436079` (HSL `208° / 29% / 37%`)
  - `--wf-accent-deep`: `#2f4558` (HSL `208° / 30% / 26%`)
  - `--wf-accent-soft`: `rgba(90, 125, 154, 0.18)`
  - `--wf-accent-ink`: `#a8c2d8`
- **2% Restrained Focal Accents** (CTA, full-quota alert, confirmation, danger — never large neon slabs):
  - **Matte Champagne Ochre** (`--wf-amber` / `--wf-amber-mid` / `--wf-amber-dark` / `--wf-amber-ink`): `#a88b54` / `#8f7340` / `#66502a` / `#d5bf90`
  - **Matte Sage Green** (`--wf-emerald` / `--wf-emerald-mid` / `--wf-emerald-dark` / `--wf-emerald-ink`): `#56836c` / `#446d58` / `#2f4d3d` / `#9cc2ae`
  - **Matte Rose Alert** (`--wf-rose` / `--wf-rose-mid` / `--wf-rose-dark` / `--wf-rose-ink`): `#99535c` / `#7d3f47` / `#592b31` / `#cfa0a6`
  - **Matte Steel Violet** (Gene Lab / Rare / Special): `--wf-violet` `#746894` / `--wf-violet-ink` `#b9b0d1`

### Quantitative Color Gates (Enforced by `tools/audit-ui.mjs`)
1. **Saturation Cap**: All chromatic UI color literals (where RGB channel spread >= 36) MUST have **HSL Saturation S <= 48%**.
2. **Dark-Mode Button Lightness Cap**: Primary/CTA/active button surfaces in dark mode MUST have **HSL Lightness L <= 58%** to prevent visual glare.
3. **Accessible Contrast**: Normal text >= 4.5:1; UI borders/icons/active states >= 3:1; never rely on color alone for state (pair with icon or text badge).
4. **Canonical Exceptions**: Official Pokémon type badges or canvas battle VFX may carry an explicit inline `/* @audit-allow-color */` comment only when representing canonical game-element data, never for generic UI chrome.

### Dual-Theme (`dark` Default + `light` Harmonized)
- `index.html` declares `<meta name="color-scheme" content="dark light">`.
- `:root` sets `color-scheme: dark`; `:root[data-theme="light"]` sets `color-scheme: light` with warm mist-slate surfaces (`#eef1f5` -> `#e4e8ee`, panels `#f8f9fb`, cards `#ffffff`, borders `#cdd5e0`, text `#242c38` / `#5c687a`, muted slate-blue & bronze-ochre inks) so light mode is equally calm and non-glaring.

---

## 2. Layout & Portrait Shell Iron Rules (P0 Red Lines)

1. **Pure 430px Portrait Frame**: `body` and `#app` stay locked to `width: min(100%, var(--phone-w, 430px))`, centered horizontally on desktop, zero horizontal overflow down to `360px`.
2. **No `100vw` & No Desktop Breakpoints**: Never use `100vw` (causes scrollbar overflow) or `@media (min-width: >= 600px)` desktop layouts. Only `@media (min-width: 431px)` is permitted for outer frame borders on wider viewports.
3. **Locked `position: fixed` Overlays**: Every full-width `position: fixed` bar, bottom dock, backdrop, or modal container MUST lock width with `left: 0; right: 0; width: min(100%, var(--phone-w, 430px)); margin-inline: auto;`.
4. **Option A Topbar Preservation**: Single 46px sticky row (`[Avatar + Name]` · `[Poké Ball]` · `[Gold K]` · `[Honor Coin]` · `[Settings]`), uniform `11px` tabular-nums, floating `20×20` icons overlapping left capsule rims, zero extra currencies or redundant buttons.
5. **Hidden Locked Features**: Un-unlocked features stay completely hidden (never gray lock placeholders). Preserve Cover Direction B (Team Rocket industrial dark) and `99 -> 999 / 4h` quota & anti-cheat loop.

---

## 3. `html.px` Pixel-Theme Isolation Rule

`bundle/app.c8a85126eb.css` applies high-specificity pixel overrides via `.px :is(...):not(#_)` with `--bc: var(--red)` and `::before`/`::after` pseudo-border layers.

Whenever styling a button, tab, segment, or header in `bundle/starpoint-theme.css`:
1. Mirror the selector with `:root.px <selector>:not(#_)`.
2. Explicitly reset `--bc` and `border-image: none !important`.
3. Explicitly suppress or restyle `:root.px <selector>:not(#_)::before` and `::after` so legacy red pixel borders never leak through.

---

## 4. Standard `.wf-*` Component Primitives

All new and refactored UI modules MUST reuse these shared classes from `bundle/starpoint-theme.css` instead of writing inline `style="..."` or hardcoded colors:

| Primitive | Purpose |
|---|---|
| `.wf-panel` | Level-1 section container (`--wf-bg-panel`, 14px radius, subtle tactile bottom edge) |
| `.wf-card`, `.wf-card-interactive` | Level-2 item/row/entry card (`--wf-bg-card`, 12px radius) |
| `.wf-banner`, `.wf-hero` | Matte slate-steel section header strip with subtle top specular border |
| `.wf-segment` | Segmented tab container (`--wf-seg-bg`, 12px radius) |
| `.wf-pill`, `.wf-chip`, `.wf-tag` | Compact status/tag capsules (`--wf-tone-accent`, `--wf-tone-amber`, `--wf-tone-sage`, `--wf-tone-rose`, `--wf-tone-violet`) |
| `.wf-btn`, `.wf-btn-accent`, `.wf-btn-gold`, `.wf-btn-emerald`, `.wf-btn-rose`, `.wf-btn-slate` | Tactile 3D beveled buttons with matte low-saturation surfaces (`L <= 58%`) |
| `.wf-row`, `.wf-stack`, `.wf-grid-2`, `.wf-empty`, `.wf-muted`, `.wf-mono`, `.wf-prog` | Layout & utility helpers eliminating inline `style="..."` in JS templates |

---

## 5. New Page / Module Development Checklist

Before committing any UI or JS template change:
- [ ] Zero hardcoded high-saturation colors (`S > 48%`) in CSS or JS; use `--wf-*` tokens.
- [ ] Zero static inline `style="..."` in JS templates (only dynamic runtime values like progress `width:${pct}%` allowed).
- [ ] Verified at both `1280×800` (430px centered frame) and `360×800` narrow mobile viewport with zero horizontal scroll (`scrollWidth <= clientWidth`).
- [ ] Verified in both dark (default) and light (`data-theme="light"`) modes with `html.px` active.
- [ ] All static image assets exist on disk (0 HTTP 404s) and all `data-screen` links match a real `#screen-*`.
- [ ] `node tools/audit-ui.mjs --strict` passes with **Score >= 95/100, P0 = 0**.
- [ ] All modified JS files pass `node --check` and regression scripts pass.
