---
name: ui-consistency-audit
description: >-
  Audits frontend UI consistency, light/dark theme token compliance, component reuse, icon standardization,
  and Vercel Web Interface Guidelines across Emerald Rogue Web (`apps/web/src` and `packages/rogue-core/src/cosmetics.ts`).
  Use when asked to audit UI consistency, check design system adherence, inspect dark-mode or layout drift, or review UI before release.
---

# UI Consistency Audit

Performs a repeatable dual-standard UI consistency audit combining:
1. **Project UI Iron Rules**: [UI_COMPONENT_STANDARD.md](../../../docs/UI_COMPONENT_STANDARD.md) (container nesting <= 1, bare sprites/avatars without inner boxes, `<WfSegment>` reuse, consistent modal layers, icon-first minimal UI, 390x844 mobile-first layout, light/dark parity).
2. **Vercel Web Design Guidelines**: [vercel-web-design-guidelines.md](./references/vercel-web-design-guidelines.md) (accessibility, focus rings, animation properties, semantics).

## Steps

1. Run the zero-dependency scanner from the repository root:
   ```powershell
   node .agents/skills/ui-consistency-audit/scripts/audit-ui-consistency.mjs
   ```
   Optional flags:
   - `--dir <subdir>` — scope `.tsx` scanning to a relative folder under `apps/web/src` (e.g., `--dir pages`).
   - `--json` — output structured JSON for automated aggregation.

2. Cross-check flagged `file:line` sites against:
   - [UI_COMPONENT_STANDARD.md](../../../docs/UI_COMPONENT_STANDARD.md)
   - [vercel-web-design-guidelines.md](./references/vercel-web-design-guidelines.md)

3. Manually verify potential false positives before reporting:
   - Light/dark color checks: ignore containers inside `.theme-keep-dark` or `.wf-keep-white`, or intentional stage overlays (`bg-black/20`).
   - Boxed sprites: confirm non-button wrappers actually render `PokemonSprite` / `ItemSprite` / `TrainerAvatar` inside a `rounded-*` + `bg-`/`border-` container rather than a clickable grid card `<button>`.
   - `div-onclick`: ignore modal backdrop dismiss layers (`fixed inset-0`) and inner `stopPropagation` wrappers if paired with keyboard/button close controls.

4. Produce a concise Chinese report grouped by **P0 (Theme & Project Iron Rules)**, **P1 (Component, Modal & Icon Consistency)**, and **P2 (Vercel Web Design Guidelines)**, using clickable `file:///` links and exact counts/line numbers observed from the script output.
