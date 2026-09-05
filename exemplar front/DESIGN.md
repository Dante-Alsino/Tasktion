---
name: Linear Minimalist
colors:
  surface: '#12131a'
  surface-dim: '#12131a'
  surface-bright: '#383941'
  surface-container-lowest: '#0d0e15'
  surface-container-low: '#1a1b22'
  surface-container: '#1e1f26'
  surface-container-high: '#292931'
  surface-container-highest: '#33343c'
  on-surface: '#e3e1ec'
  on-surface-variant: '#ccc3d8'
  inverse-surface: '#e3e1ec'
  inverse-on-surface: '#2f3038'
  outline: '#958da1'
  outline-variant: '#4a4455'
  surface-tint: '#d2bbff'
  primary: '#d2bbff'
  on-primary: '#3f008e'
  primary-container: '#7c3aed'
  on-primary-container: '#ede0ff'
  inverse-primary: '#732ee4'
  secondary: '#c0c1ff'
  on-secondary: '#1000a9'
  secondary-container: '#3131c0'
  on-secondary-container: '#b0b2ff'
  tertiary: '#ddb7ff'
  on-tertiary: '#490080'
  tertiary-container: '#8d36db'
  on-tertiary-container: '#f2dfff'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#eaddff'
  primary-fixed-dim: '#d2bbff'
  on-primary-fixed: '#25005a'
  on-primary-fixed-variant: '#5a00c6'
  secondary-fixed: '#e1e0ff'
  secondary-fixed-dim: '#c0c1ff'
  on-secondary-fixed: '#07006c'
  on-secondary-fixed-variant: '#2f2ebe'
  tertiary-fixed: '#f0dbff'
  tertiary-fixed-dim: '#ddb7ff'
  on-tertiary-fixed: '#2c0051'
  on-tertiary-fixed-variant: '#6900b3'
  background: '#12131a'
  on-background: '#e3e1ec'
  surface-variant: '#33343c'
typography:
  display-xl:
    fontFamily: Geist
    fontSize: 48px
    fontWeight: '600'
    lineHeight: 52px
    letterSpacing: -0.035em
  display-xl-mobile:
    fontFamily: Geist
    fontSize: 32px
    fontWeight: '600'
    lineHeight: 38px
    letterSpacing: -0.025em
  headline-lg:
    fontFamily: Geist
    fontSize: 32px
    fontWeight: '500'
    lineHeight: 38px
    letterSpacing: -0.025em
  headline-lg-mobile:
    fontFamily: Geist
    fontSize: 24px
    fontWeight: '500'
    lineHeight: 30px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Geist
    fontSize: 20px
    fontWeight: '500'
    lineHeight: 26px
    letterSpacing: -0.02em
  headline-sm:
    fontFamily: Geist
    fontSize: 16px
    fontWeight: '500'
    lineHeight: 22px
    letterSpacing: -0.015em
  body-lg:
    fontFamily: Geist
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
    letterSpacing: -0.01em
  body-md:
    fontFamily: Geist
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: -0.005em
  body-sm:
    fontFamily: Geist
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
    letterSpacing: 0em
  label-md:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.02em
  label-sm:
    fontFamily: JetBrains Mono
    fontSize: 10px
    fontWeight: '500'
    lineHeight: 14px
    letterSpacing: 0.04em
  code-sm:
    fontFamily: JetBrains Mono
    fontSize: 11px
    fontWeight: '400'
    lineHeight: 15px
    letterSpacing: -0.01em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  space-xxs: 0.125rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.75rem
  space-base: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
  space-2xl: 3rem
  space-3xl: 4rem
  sidebar-width: 16rem
  inspector-width: 22rem
  gutter-desktop: 1.5rem
  gutter-mobile: 1rem
---

## Brand & Style

The design system embodies precision engineering, monastic focus, and high-velocity execution. Inspired by the tactical clarity of Linear and the restrained craftsmanship of Apple hardware interfaces, it treats productivity software as an instrument rather than a workspace. The aesthetic fuses extreme minimalism with subtle computational intelligence—characterized by cavernous spatial rhythm, micro-textures, hairline structural separations, and soft optical luminescence.

The target audience comprises software engineers, founders, systems architects, and detail-obsessed knowledge workers who value keyboard-first speed and visual calm. The emotional response should be one of deep cognitive ease, spatial mastery, and tactile responsiveness. Gamification signals (XP, streaks, tier thresholds) and AI surfaces never intrude via loud decorative elements; instead, they manifest as precise spectral gradients, delicate edge glows, and micro-metric badges integrated into the UI architecture.

## Colors

The design system operates with a dark-first bias, engineered from a deep slate-neutral substrate (`#09090B` / `zinc-950`) ascending through calibrated container surfaces (`#18181B` / `zinc-900` and `#27272A` / `zinc-800`). The chromatic palette avoids pure black to prevent harsh OLED clipping, relying on ultra-low-chroma zinc tones for optical depth.

- **Primary Violet (`#7C3AED` / violet-600)**: Used for primary interactive triggers, active task states, critical keybindings, and high-emphasis focus indicators.
- **Secondary Indigo (`#6366F1` / indigo-500)**: Serves as the navigational bridge, secondary selections, and paired gradient endpoint alongside the primary violet.
- **Tertiary Mauve / Electric Purple (`#A855F7` / purple-500)**: Reserved strictly for AI-assisted operations, synthetic autocomplete triggers, and dynamic intelligence states.
- **Surface Foundations**:
  - Root Canvas: `zinc-950` (`#09090B`)
  - Elevated Container / Board Canvas: `zinc-900` (`#18181B`)
  - Card & Interactive Surface: `zinc-900/80` with `zinc-800` (`#27272A`) resting hairline boundaries
  - Subtle Border: `rgba(255, 255, 255, 0.08)` in dark mode; `zinc-200` (`#E4E4E7`) in light mode
- **Gamification & AI Tokens**:
  - XP & Progression: Linear spectral wash spanning `violet-600` (`#7C3AED`) to `indigo-500` (`#6366F1`)
  - AI Ambient Glow: Radial diffuse layer tinted with `rgba(168, 85, 247, 0.15)` fading into `transparent`
  - High-tier Velocity Badge: Amber-zinc hybrid (`#F59E0B` at 10% opacity, stroke at 30%)

## Typography

Typography prioritizes functional density and horizontal rhythm. Geist is deployed across headlines and copy to enforce clean, geometric proportion with minimal visual noise. Headlines use medium weight with tight negative letter-spacing (`-0.02em` to `-0.035em`) to eliminate typographic flaccidity and echo high-precision industrial tooling.

JetBrains Mono handles all programmatic metadata: task IDs (`ENG-104`), shortcut triggers (`⌘K`), progression meters (`+250 XP`), date anchors, and status chips. Numbers must always use tabular figures (`font-variant-numeric: tabular-nums`) to preserve columnar alignment across boards, lists, and status feeds.

## Layout & Spacing

The layout is architected around a flexible, pane-based workstation grid. It transitions between two primary modes: a distraction-free single-column focus view (max-width `768px`) and an edge-to-edge tri-pane engineering matrix (collapsible sidebar, variable-width multi-board or list column, and context-bound detail drawer).

- **Desktop (1280px+)**: Multi-column fluid container system. Sidebar locked to `16rem`, central task engine dynamic (`1fr`), and detail inspector locked to `22rem`. Gutters adhere strictly to `1.5rem` (`space-lg`), with internal component padding standardized at `0.75rem` (`space-md`) for compact rows and `1.25rem` for cards.
- **Tablet (768px - 1279px)**: Detail inspector switches to an absolute slide-over drawer with backdrop blur. Sidebar collapses to a `3.5rem` icon-rail.
- **Mobile (<768px)**: Strict single-axis layout. Margins collapse to `1rem` (`gutter-mobile`). Split views stack into clean hierarchical screen stacks navigated via horizontal swipe gestures and keyboard bottom sheets.

## Elevation & Depth

Visual hierarchy abandons heavy, muddy drop shadows in favor of precise physical separation: hair-thin borders, layered surface luminances, and ambient optical flares.

1. **Layer 0 (Baseboard)**: `#09090B`. The foundational ground. Zero shadow, zero border.
2. **Layer 1 (Card & Board Units)**: `#121215`. Bound by a 1px continuous stroke of `rgba(255, 255, 255, 0.06)` (dark) or `zinc-200` (light). Elevation is achieved via contrast, not shadow.
3. **Layer 2 (Floating Overlays, Command Bar, Popovers)**: `#18181B` with `backdrop-filter: blur(16px)`. Enclosed by a 1px border of `rgba(255, 255, 255, 0.12)`. Supported by an ultra-diffuse ambient floor shadow: `0 16px 40px -12px rgba(0, 0, 0, 0.6)`.
4. **Layer 3 (AI Synthesis & Active Focus State)**: Defined by an inner border reflection (`inset 0 1px 0 rgba(255, 255, 255, 0.15)`) coupled with an exterior radial perimeter aura: `0 0 24px -4px rgba(124, 58, 237, 0.22)`.

## Shapes

The geometric signature uses refined, continuous roundedness. Standard interactive cards, panels, modals, and list detail containers use `rounded-2xl` (`1rem` / `16px`) to soften dense analytical interfaces and convey an Apple-grade hardware silhouette.

Interior micro-elements—such as command-line keys, badges, action chips, and nested input bars—step down gracefully to `rounded-lg` (`0.5rem` / `8px`) or `rounded-md` (`0.375rem` / `6px`) to ensure nested curvature geometry remains harmonious without bulging or optical friction.

## Components

### Buttons
- **Primary**: Solid gradient fill (`from-violet-600 to-indigo-600`) with a subtle 1px top highlight (`inset 0 1px 0 rgba(255, 255, 255, 0.2)`). Text is white, Geist 13px medium. Hover state initiates subtle brightening via opacity adjustments without movement. Active state scales to `0.98`.
- **Secondary / Ghost**: Background is `zinc-900/60` with a 1px border of `zinc-800`. On hover, background shifts to `zinc-800/80` and border to `zinc-700`.
- **Keyboard Action Trigger**: Embedded micro-pill on button trailing edge containing the shortcut key combination rendered in `JetBrains Mono` at `10px`, foregrounded in `zinc-400`.

### Task Cards
- Built on `rounded-2xl` geometry with background `#121215`, wrapped in a crisp 1px stroke of `zinc-800/60`.
- Hover introduces an ultra-subtle border shift to `zinc-700` and activates a low-intensity indigo-violet back-glow.
- Card header hosts the mono issue key (`ENG-302`), followed by the Geist medium title. Metadata sits on the lower row: assignee avatar, priority icon, dynamic label chips, and XP rewards.

### Badges & XP Chips
- **Status & Priority**: Compact height (`20px`), `rounded-md`, composed of `zinc-900` fill and hairline `zinc-800` borders. Text uses `label-sm` (10px JetBrains Mono).
- **Gamification (XP & Level)**: Pill-shaped badge featuring a dark purple background (`rgba(124, 58, 237, 0.12)`), text tinted in `violet-300`, flanked by an animated micro-sheen on rank increase. Level indicators display as `LVL 04` in high-contrast mono.

### AI Intelligence Elements
- **AI Query Input & Generation Zones**: Enclosed in a dynamic border that shifts between `violet-500/40` and `indigo-500/40` with an animated ambient back-blur (`blur-xl` at 15% opacity).
- Contains an inline tertiary purple wand indicator with a shimmering gradient overlay across the placeholder text.

### Inputs & Selectors
- Background is `zinc-900/40`, border is `zinc-800`, border-radius is `0.5rem` (`rounded-lg`).
- Focus state strips standard browser outlines, engaging a 1px border of `violet-500` and an instant inner ring `ring-1 ring-violet-500/50`.

### Checkboxes & State Toggles
- Custom `16x16px` boxes with `rounded-md` corners. Resting state is an unadorned border of `zinc-700`. Checked state flashes an instant scale bounce, filling with `violet-600` and displaying a crisp white micro-check.