---
name: "Kitsune Design System"
description: "Warm, tactile study-room desktop classroom design system with light paper and dark chalkboard modes, starring an animated pixel-art fox AI teacher."
---

## Overview

**Kitsune** is a playful, tactile AI learning harness disguised as a cozy desktop classroom. An animated pixel-art fox teacher in a brown suit guides learners through uploaded documents, videos, and topics across structured modules, live quizzes, and interactive slides.

The visual direction blends **Tactile Paper & Chalkboard Craft** with **Warm Modern Desktop Utility**: generous breathing room, crisp surface tiers, subtle tactile borders, and purposeful micro-animations on every tab, button, and slide transition—supporting both a sunlit **Light Study Room** and a cozy **Dark Chalkboard** theme.

## Colors

The palette pairs **Terracotta Fox** (`#D95D24` family) as the primary interactive accent with **Chalkboard Sage** (`#648F7B` family) for learning progress, quiz passes, and secondary actions, and **Desk-Lamp Honey** (`#FDC57E` family) for streaks, XP highlights, and teacher badges.

- **Primary:** Terracotta Fox drives primary CTAs, active navigation states, and key classroom controls.
- **Secondary:** Chalkboard Sage anchors positive verdicts, completed modules, and study progress bars.
- **Tertiary:** Desk-Lamp Honey highlights streaks, quiz bests, and warm callouts.
- **Surfaces:** Sunlit warm paper (`#FFF8F6`) in light mode and deep warm espresso (`#1C110C`) in dark mode—never pure `#000000` for UI surfaces, keeping the fox sprite's own stage framed cleanly.

```yaml
colors:
  brand-fox: "#D95D24"
  brand-sage: "#648F7B"
  brand-honey: "#FDC57E"
  light:
    primary: "#A23900"
    on-primary: "#FFFFFF"
    primary-container: "#C64F16"
    on-primary-container: "#FFFBFF"
    secondary: "#3D6754"
    on-secondary: "#FFFFFF"
    secondary-container: "#BFEDD5"
    on-secondary-container: "#436D5A"
    tertiary: "#7C5417"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#986C2E"
    on-tertiary-container: "#FFFBFF"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FFF8F6"
    on-background: "#251914"
    surface: "#FFF8F6"
    surface-dim: "#ECD5CD"
    surface-bright: "#FFF8F6"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#FFF1EC"
    surface-container: "#FFE9E2"
    surface-container-high: "#FBE3DB"
    surface-container-highest: "#F5DED6"
    on-surface: "#251914"
    surface-variant: "#FDDBD0"
    on-surface-variant: "#584239"
    outline: "#8C7168"
    outline-variant: "#DFC0B4"
    inverse-surface: "#3B2D28"
    inverse-on-surface: "#FFEDE7"
    inverse-primary: "#FFB599"
    shadow: "#000000"
    scrim: "#000000"
  dark:
    primary: "#FFB599"
    on-primary: "#5A1C00"
    primary-container: "#EB6A30"
    on-primary-container: "#360E00"
    secondary: "#A3D0BA"
    on-secondary: "#0A3728"
    secondary-container: "#275140"
    on-secondary-container: "#95C2AC"
    tertiary: "#F4BD76"
    on-tertiary: "#462A00"
    tertiary-container: "#B88847"
    on-tertiary-container: "#291700"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#1C110C"
    on-background: "#F5DED6"
    surface: "#1C110C"
    surface-dim: "#1C110C"
    surface-bright: "#443631"
    surface-container-lowest: "#160C08"
    surface-container-low: "#251914"
    surface-container: "#291D18"
    surface-container-high: "#342722"
    surface-container-highest: "#40322C"
    on-surface: "#F5DED6"
    surface-variant: "#584239"
    on-surface-variant: "#DFC0B4"
    outline: "#A78B80"
    outline-variant: "#584239"
    inverse-surface: "#F5DED6"
    inverse-on-surface: "#3B2D28"
    inverse-primary: "#A63B00"
    shadow: "#000000"
    scrim: "#000000"
```

## Typography

**Fredoka** brings friendly, approachable classroom warmth to display and section headings; **Source Sans 3** ensures crisp, effortless reading across lesson slides, transcripts, and explanations; and **Source Code Pro** renders live tok/s, ETAs, context lengths, and hardware telemetry with tabular precision.

```yaml
typography:
  display-lg:
    fontFamily: "Fredoka"
    fontSize: 40px
    fontWeight: 600
    lineHeight: 46px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Fredoka"
    fontSize: 30px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Fredoka"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Fredoka"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Fredoka"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Source Sans 3"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Source Sans 3"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Source Sans 3"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Source Sans 3"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
```

## Layout & Spacing

Kitsune uses a **Desktop App Shell** (`1280px`+ primary viewport, responsive down to mobile/tablet) wrapped in a custom draggable **36px Title Bar** and a persistent **220px Side Rail** (collapsible on compact widths). Content grids use an **8px base spacing scale** (`4px` half-step for tight pill/chip padding) with generous `24px`–`32px` page margins.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Depth relies on **tonal surface layering** (`surface` → `surface-container-low` → `surface-container`) paired with crisp `1px` `outline-variant` borders rather than heavy drop shadows. Interactive classroom cards and slide boards lift subtly on hover with a soft warm shadow and border highlight.

## Shapes

Friendly, tactile rounded corners soften the desktop harness: `12px` for classroom cards and slide boards, `8px` for buttons and inputs, and `9999px` pills for status chips, streaks, and ETA badges.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Every button, tab, slide, and teacher reaction feels alive and responsive without blocking work. Micro-interactions (button press, tab indicator glide, hover lift) settle in `120ms`; classroom slides and cards enter with a crisp paper-slide deceleration (`260ms`); and the fox teacher transitions pose-to-pose via sprite frames. Always honor `prefers-reduced-motion` and animate only `transform`, `opacity`, and color.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  slide-enter:
    duration: 260ms
    delay: 0ms
    timingFunction: cubic-bezier(0.16, 1, 0.3, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Encouraging, witty, and clear—like a sharp, friendly tutor who respects your time. Never robotic or buzzword-heavy.
- **Capitalisation:** Sentence case for labels, headings, and helper text; Title Case only for classroom titles and proper nouns.
- **Action Labels:** Verb-first outcomes (`Start Class`, `Continue Module 2`, `Test Engine`, `Add Classroom`), never vague `Submit` or `OK`.
- **Telemetry:** Always pair numbers with units (`42.8 tok/s`, `~45s ETA`, `4/6 scenes`, `88% best`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
