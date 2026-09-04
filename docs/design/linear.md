# Linear — Editorial Minimalism (Refined Swiss)

> **Superseded by [`../brand-guidelines.md`](../brand-guidelines.md).**
>
> This describes the earlier austere phase — flat, greyscale, one hairline
> accent, no gradients or shadows. The product has since moved to a vivid
> indigo→violet brand system with real elevation, iconography and spring
> motion. Kept for the reasoning behind the typographic and density rules,
> which carried forward. Where the two disagree, brand-guidelines.md wins.

Reference DESIGN.md for calm-neutral SaaS with one surgical accent.

## 1. Visual Theme & Atmosphere

Editorial minimalism. Surgical. Understated. Every pixel earns its place. Inspired by late-90s Swiss graphic design meeting modern SaaS.

Mood: precise, fast, quietly confident.

## 2. Color Palette & Roles

```
--bg:              #ffffff   /* light mode */
--bg-alt:          #fafafa
--surface:         #f4f4f5
--bg-dark:         #0a0a0c   /* dark mode base, near-black */
--surface-dark:    #18181b
--text:            #0a0a0c
--text-muted:      #6b6b76
--text-dim:        #a0a0ab
--border:          #e4e4e7
--border-strong:   #d4d4d8
--accent:          #2952e3   /* electric indigo, use sparingly */
--accent-hover:    #1f42c4
```

Rule: accent only on primary action, link underlines, and focus rings. Never on backgrounds.

## 3. Typography Rules

- **Headlines:** `Inter`, fallback system-ui. Deliberately large weight jumps — h1 800, h2 700, h3 600 — so hierarchy reads before the words do. Letter-spacing −0.5% at headline sizes.
- **Body:** Inter, weight 400.
- **UI labels:** Inter, weight 500, 13–14px.
- **Mono:** `Berkeley Mono`, fallback `SF Mono`.

Scale: 11 / 13 / 14 / 16 / 18 / 22 / 28 / 36 / 48 / 64.

No serif. No italics for emphasis — use weight 600.

## 4. Component Stylings

**Buttons**

- Primary: `--accent` fill, white text, radius 6px, padding 8/14, weight 500.
- Secondary: `--surface` fill, `--text` color, `--border` outline.
- Ghost: text-only, accent on hover.

**Cards**

- `--bg-alt` background, `--border` 1px, radius 8px.
- Hover: border shifts to `--border-strong`. No shadow ever.

**Inputs**

- 1px `--border`, radius 6px, padding 8/12.
- Focus: 2px `--accent` ring, 2px offset.

**Keyboard hints**

- `kbd` styled as outlined mono characters, 11px, `--surface` background, `--border` outline, 4px radius.

## 5. Layout Principles

- 1200px max, 24px gutter, 12-column.
- 4px base unit. 4/8/12/16/24/32/48/64 spacing scale.
- Dense by default. Information per pixel is the goal.

## 5b. Motion

`framer-motion`, wrapped once in `MotionConfig reducedMotion="user"` at the
app root — no component needs its own `prefers-reduced-motion` check.
Shared variants live in `apps/web/src/lib/motion.ts`; reuse them rather than
inventing new durations per component.

- **Lists** (`listContainer`/`listItem`): rows/cards fade and rise in with a
  35ms stagger. Quick — a list is data, not a performance.
- **Panels** (`panelVariants`): inline forms and view-swaps (an invoice's
  detail view, an offer's counter form) cross-fade with a small vertical
  shift via `AnimatePresence`.
- **Dialogs** (`dialogVariants` + `backdropVariants`): the one place scale
  reads as depth — a floating sheet scales in from 0.98.
- **Pages** (`pageVariants`): the active view cross-fades on navigation,
  keyed by route in `AppShell`.
- **Status** (`StatusChip`): the tone dot and label crossfade on change
  instead of snapping, so a deal or invoice moving stage is something the
  eye catches.

## 6. Depth & Elevation

Flat. Border-based depth only. Shadows reserved for popovers and dropdowns (single `0 2px 8px rgba(0,0,0,0.04)`).

## 7. Do's and Don'ts

**Do**

- Use the accent as punctuation, not paragraph.
- Keep UI density high — users are pros.
- Ship keyboard shortcuts. Surface them in the UI.

**Don't**

- Round corners beyond 6px.
- Use drop shadows on cards or buttons.
- Introduce a second accent color.
- Apply gradients to anything.

## 8. Responsive Behavior

- Sidebar collapses to bottom-nav at 768px.
- Tables transform to stacked key-value pairs below 640px.
- Headlines scale down one step per breakpoint.

## 9. Agent Prompt Guide

Bias: high information density, Inter everywhere, one accent, 1px borders, 6px radius max, keyboard-first UX.

Reject: shadowed cards, multi-color palettes, rounded pills, icon-heavy interfaces, hero illustrations.
