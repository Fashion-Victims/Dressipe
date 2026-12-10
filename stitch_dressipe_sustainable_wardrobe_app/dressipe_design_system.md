---
name: "Dressipe Design System"
description: "Minimal, calm, bento-structured design system for Dressipe, a sustainable personal wardrobe app built around Pantone Aqua Splash and crisp white space."
---

## Overview

Dressipe is a sustainable wardrobe app built around a calm, uncluttered philosophy: "dress with what you already own." The interface feels like a sunlit, thoughtfully organized dressing room—airy, unhurried, and tactile. Generous `#F6F7F5` off-white space frames isolated garment photography, soft 28px bento cards, and pill-shaped controls.

The visual language pairs **Minimalism** with **Soft Tactility**. Every garment sits alone on a clean, distraction-free card without prices, brand labels, or shopping cues. Pantone **Aqua Splash** (`#96CDD0`) brings a refreshing, serene focal accent for primary actions and active states, grounded by deep **Charcoal** (`#1E2A2B`) typography and floating action controls.

## Colors

The palette is anchored by Pantone **Aqua Splash** (`#96CDD0`) as the primary interactive fill—always paired with dark **Charcoal** (`#1E2A2B`) text for effortless legibility. Surfaces alternate between warm off-white (`#F6F7F5`), pure white (`#FFFFFF`), and a whisper-light Aqua Splash tint (`#EBF5F5`) for highlight cards.

- **Primary (`aqua-splash`):** `#96CDD0` for main pill buttons, active navigation tabs, selected filter chips, and highlight cards. Text on Aqua Splash is always dark (`#1E2A2B`).
- **Secondary (`charcoal`):** `#1E2A2B` for primary typography, floating circular icon buttons (heart, share, download), and the raised central "+" tab bar button.
- **Accents:** Used sparingly only for wardrobe category tags and subtle indicators—**Summer Sun** (`#EDE35B`), **Jasmine Green** (`#8FC658`), **Fruit Dove** (`#C06378`), and **Baja Blue** (`#626EA9`).
- **Destructive (`racing-red`):** `#AE2B33` reserved strictly for delete actions and warnings.

```yaml
colors:
  primary: "#96CDD0"
  on-primary: "#1E2A2B"
  aqua-splash: "#96CDD0"
  secondary: "#1E2A2B"
  on-secondary: "#FFFFFF"
  charcoal: "#1E2A2B"
  surface: "#F6F7F5"
  on-surface: "#1E2A2B"
  on-surface-variant: "#546162"
  surface-container: "#FFFFFF"
  surface-container-low: "#F6F7F5"
  surface-container-tint: "#EBF5F5"
  outline: "#BCC9CA"
  outline-variant: "#E2E8E8"
  summer-sun: "#EDE35B"
  jasmine-green: "#8FC658"
  fruit-dove: "#C06378"
  baja-blue: "#626EA9"
  racing-red: "#AE2B33"
  error: "#AE2B33"
  on-error: "#FFFFFF"
```

## Typography

**Lato** serves as the single friendly, modern sans-serif family across all roles, chosen for its warm, rounded proportions and clean legibility at small metadata sizes. Greetings and supportive subtitles sit in muted grey (`on-surface-variant`) above bold titles with generous line spacing.

```yaml
typography:
  display-lg:
    fontFamily: "Lato"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.4px
  display-lg-mobile:
    fontFamily: "Lato"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.3px
  headline-lg:
    fontFamily: "Lato"
    fontSize: 34px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.3px
  headline-lg-mobile:
    fontFamily: "Lato"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "Lato"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Lato"
    fontSize: 16px
    fontWeight: 500
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Lato"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body-md:
    fontFamily: "Lato"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Lato"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Lato"
    fontSize: 15px
    fontWeight: 700
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Lato"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Lato"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
```

## Layout & Spacing

Mobile-first **bento-style grid** (`390px` viewport) combining large hero cards, tall portrait cards, and small square cards in a tidy asymmetric rhythm with `12px` gaps (`gutter-bento`). Outer page margins stay airy at `20px`, and internal card padding is `16px`.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-bento: 12px
  gutter-md: 16px
  page-margin: 20px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
```

## Elevation & Depth

Hierarchy relies on **tonal surface contrast** (`#F6F7F5` canvas vs. `#FFFFFF` and `#EBF5F5` cards) rather than borders or heavy shadows. Cards have **no harsh borders** and **no drop shadows**. Only floating interactive elements—such as circular charcoal action buttons, the raised "+" tab bar button, and try-on garment popover cards—carry a very soft ambient shadow (`0 8px 24px rgba(30, 42, 43, 0.08)`).

## Shapes

Soft, organic geometry defines every container. Bento cards use a generous `28px` corner radius (`rounded-card` / `rounded-xl`). Selected cards feature a smooth **inverted-corner cutout** in the bottom-right or top-right corner to nest a circular action button seamlessly. All buttons, filter chips, and carousel dots are fully pill-shaped (`9999px`).

```yaml
rounded:
  sm: 8px
  DEFAULT: 14px
  md: 16px
  lg: 20px
  xl: 28px
  card: 28px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel calm, light, and responsive. Button presses and chip selections settle in `120ms` with gentle opacity/scale feedback; try-on garment popovers and bottom sheets enter smoothly over `240ms`. Nothing bounces aggressively or loops purely for decoration.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Warm, encouraging, and calm—like a thoughtful friend helping you get dressed. Never pushy, commercial, or sales-oriented.
- **Strict Constraints:** **Never** display prices, brand names, "buy" CTAs, shopping carts, or shop icons. Every item belongs to the user's own closet.
- **Capitalisation & Labels:** Sentence case for headings, greetings, and buttons ("Create account", "Log in", "Try the demo account"). Garment metadata uses concise, human phrasing ("Linen shirt", "Sage · worn 4 times").

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
