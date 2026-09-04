# REBMS — Brand Guidelines

Supersedes `docs/design/linear.md`, which described the earlier austere phase.
Where the two disagree, this document wins.

## 1. Positioning

REBMS is the system of record for brokerage activity. Every enquiry, visit and
negotiation is traceable to a named broker, and commission is computed from
evidence rather than memory.

**Personality:** confident, precise, modern. It should feel like a product a
team chose, not one their employer imposed. Substance first — but the surface
should signal that the substance is there.

**Mood words:** assured · engineered · vivid · quick

## 2. Logo

The mark is a rounded tile carrying an `R`, filled with the brand gradient.
Wordmark sets `REBMS` in Outfit 700 with tight tracking beside it.

- **Clear space:** at least the height of the tile's corner radius on all sides.
- **Minimum size:** 20px tile.
- Never place the gradient tile on another gradient. On colour, use the solid
  white knockout instead.

## 3. Colour

The palette is one vivid brand ramp plus a cool data accent, over rich
neutrals. Colour carries meaning: brand for actions, accent for figures,
semantics for state. Nothing is coloured for decoration alone.

### Brand — Indigo → Violet

| Step | Hex | Usage |
|------|-----|-------|
| 50 | `#EEF0FF` | tinted surfaces |
| 100 | `#E0E3FF` | hover wash |
| 200 | `#C6CBFF` | borders on tint |
| 300 | `#A5ABFF` | dark-mode text on brand |
| 400 | `#818BFC` | dark-mode links |
| 500 | `#6366F1` | gradient start |
| 600 | `#4F46E5` | **primary action** |
| 700 | `#4338CA` | pressed |
| 800 | `#3730A3` | dense text on tint |
| 900 | `#312E81` | — |
| 950 | `#1E1B4B` | dark-mode brand surface |

**Brand gradient:** `#6366F1 → #8B5CF6 → #A855F7` at 135°. Reserved for the
logo mark, primary buttons, hero moments and stat-tile icons.

### Accent — Cyan (figures and data)

`#06B6D4` primary, `#22D3EE` light, `#0E7490` deep. Used on metrics,
sparklines, chart series and the focus ring on data inputs — never on a
primary button, which is always brand.

### Semantic

| Role | Hex | Meaning |
|------|-----|---------|
| Success | `#10B981` | verified, paid, closed |
| Warning | `#F59E0B` | pending, awaiting reply |
| Danger | `#EF4444` | rejected, disputed |
| Info | `#3B82F6` | active, in progress |

Semantic colour is worn as a tinted chip — coloured text on a 10% wash of
itself with a matching ring — not as a grey chip with a coloured dot.

### Neutrals

Light: `#FFFFFF` page, `#F8FAFC` sunken, `#F1F5F9` wash, `#E2E8F0` border.
Dark: `#0B0B14` page, `#12121D` raised, `#1A1A29` wash, `#2A2A3D` border.
Text: `#0F172A` / `#64748B` muted light; `#F8FAFC` / `#94A3B8` muted dark.

### Accessibility

Body text holds 4.5:1, large text and UI components 3:1. Gradient buttons
carry white text against the darkest gradient stop, never the lightest.

## 4. Typography

| Usage | Font | Weight | Size |
|-------|------|--------|------|
| Display / H1 | Outfit | 700–800 | 32–56px |
| H2 | Outfit | 700 | 22–28px |
| H3 | Outfit | 600 | 17–19px |
| Body | Inter | 400 | 14–16px |
| UI label | Inter | 500–600 | 12–13px |
| Figures | Inter | 700, `tabular-nums` | 20–40px |
| Mono | JetBrains Mono | 400–500 | 11–13px |

Display type sets at −2% tracking. Never italics — weight carries emphasis.
Figures always use tabular numerals so columns align.

## 5. Depth

Elevation is real. Four levels, each a soft shadow rather than a hard drop:

- **Flat** — sunken wells and table rows.
- **Raised** (`shadow-soft`) — cards at rest.
- **Lifted** (`shadow-lift`) — cards on hover, with a −2px translate.
- **Floating** (`shadow-float`) — dialogs, popovers, sticky bars.

Primary actions additionally carry a brand-tinted glow
(`shadow-glow`) so the main action on a screen is unmistakable.

## 6. Shape

12px is the default card radius, 16px for feature surfaces, 10px for controls,
8px for chips, full for avatars and pills. Nothing is square.

## 7. Iconography

Lucide, 1.75px stroke, 16–20px in UI and 20–24px in feature tiles. Every
navigation item and every stat tile carries one. Icons are never decorative
filler and never emoji. Decorative icons take `aria-hidden`; icon-only buttons
take an `aria-label`.

## 8. Motion

`framer-motion` with springs, not linear fades. Motion explains where things
came from.

- **Entrances:** stagger 40ms, rise 10px, spring `{ stiffness: 320, damping: 30 }`.
- **Hover:** cards lift 2–4px into a bloomed shadow over 180ms.
- **Press:** scale 0.97, spring back.
- **Navigation:** the active-nav indicator is one element that slides between
  items via shared `layoutId` — it is never re-drawn per item.
- **Figures:** counters spring from 0 on first paint; they never tick linearly.
- **Ambience:** the auth hero runs a slow aurora drift, 18s, and stops
  entirely under reduced motion.

All of it is disabled by `MotionConfig reducedMotion="user"` at the app root.

## 9. Voice

Plain, specific, unhurried. Name the number and the consequence.

- **Do:** "Commission is billed once a deal closes."
- **Don't:** "Oops! Nothing here yet 🎉"

No exclamation marks, no emoji in product copy, no cute error messages. An
empty state says what would be here and what to do about it.
