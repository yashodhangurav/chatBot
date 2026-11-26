# YINDRA Design System

YINDRA combines Apple's disciplined precision, ChatGPT's distraction-free conversational clarity, and BeeBot's balanced spatial hierarchy while keeping YINDRA's monochrome owl brand strictly intact.

---

## 1. Brand Identity
- **Name**: `YINDRA`
- **Logo Assets**:
  - Full emblem (`owl + YINDRA + PROGRAMMING CHATBOT`): `/images/yindra-logo.png`
  - Compact owl mark: `/images/yindra-owl.png`
  - Browser favicon (`owl` square tile): `/images/yindra-favicon.png`, `/favicon.ico`
- **Rules**:
  - Never apply rainbow colors, neon glows, or gradient fills to the logo.
  - Keep original aspect ratios (`object-contain`).
  - Invert smoothly via `dark:invert` in dark surfaces so strokes remain crisp black-on-light and white-on-dark.

---

## 2. Color Tokens (`src/styles/design-tokens.css`)

### Light Theme
| Role | Token | Hex / Value |
| --- | --- | --- |
| Primary background | `--bg-primary` | `#FFFFFF` |
| Sidebar background | `--bg-sidebar` | `#F7F8FA` |
| Secondary surface | `--bg-secondary` | `#EEF0F3` |
| Input surface | `--bg-input` | `#F4F5F7` |
| Primary text | `--text-primary` | `#171B1D` |
| Secondary text | `--text-secondary` | `#585F62` |
| Muted slate text | `--text-muted` | `#A0AEBC` |
| Subtle border | `--border-subtle` | `#E5E7EB` |
| Restrained lavender accent | `--accent-lavender` | `#A4AAF4` |
| Interactive indigo accent | `--accent-primary` | `#383DE7` |
| Interactive periwinkle accent | `--accent-blue` | `#7395E6` |
| Semantic danger | `--danger` | `#D93B43` |

### Dark Theme
| Role | Token | Hex / Value |
| --- | --- | --- |
| Primary background | `--bg-primary` | `#212121` |
| Sidebar background | `--bg-sidebar` | `#171717` |
| Secondary surface | `--bg-secondary` | `#262626` |
| Input surface | `--bg-input` | `#303030` |
| Primary text | `--text-primary` | `#FFFFFF` |
| Secondary text | `--text-secondary` | `#A0A0A0` |
| Muted slate text | `--text-muted` | `#757C84` |
| Subtle border | `--border-subtle` | `#3A3A3A` |
| Restrained lavender accent | `--accent-lavender` | `#A4AAF4` |
| Interactive periwinkle accent | `--accent-primary` | `#7395E6` |
| Semantic danger | `--danger` | `#E05259` |

---

## 3. Typography
- **UI Sans**: `var(--font-sans)` (`Inter`, system UI fallbacks)
- **Code & Technical Meta**: `var(--font-mono)` (`JetBrains Mono`, monospace fallbacks)
- **Scale**:
  - Page heading: `1.25rem` (`text-xl`), `font-semibold`, `tracking-tight`
  - Section heading: `0.875rem` (`text-sm`), `font-semibold`
  - Body / chat prose: `0.875rem` (`text-sm`), `leading-relaxed`
  - Technical labels / badges / timestamps: `0.6875rem`–`0.75rem`, `font-mono`

---

## 4. Spacing, Radii & Elevation
- **Content Measure**: Chat thread & composer max-width `max-w-3xl` (`768px`), centered with generous horizontal breathing room.
- **Border Radii**:
  - Controls / inputs / sidebar rows: `8px` (`rounded-lg`, `--radius-md`)
  - Cards / dialogs / code blocks / user bubbles: `12px`–`16px` (`rounded-xl` / `rounded-2xl`, `--radius-lg` / `--radius-xl`)
  - Thinking dots / status dots: `9999px` (`--radius-full`)
- **Shadows**: Whisper-light in Light Mode (`--shadow-xs` to `--shadow-popover`), border-defined in Dark Mode so containers remain legible without muddy blurs.
- **Focus States**: All interactive controls use `--focus-ring` (`2px` restrained lavender/blue halo) via `focus-visible`.

---

## 5. Motion & Accessibility
- **Timing Curves**:
  - Entrances: `--ease-apple` (`cubic-bezier(0.22, 1, 0.36, 1)`), `180ms`–`260ms`
  - Tactile button press (`.yindra-press`): `scale(0.97)` over `120ms`
- **Rules**:
  - Animate only GPU-friendly `opacity` and `transform` (plus smooth `background-color` / `border-color` / `color` theme transitions).
  - Never animate already-loaded conversation history rows when switching chats or hydrating.
  - `@media (prefers-reduced-motion: reduce)` disables non-essential motion, ripples, and smooth scroll immediately.

---

## 6. Theme & SSR Hydration Architecture
- Centralized provider: `src/components/providers/ThemeProvider.tsx` (`light` | `dark` | `system`) persisted under `localStorage["yindra_theme"]`.
- Tailwind v4 uses `@custom-variant dark (&:where(.dark, .dark *));` so `dark:*` utilities and CSS custom properties stay synchronized in Light, Dark, and OS-following System modes.
- Pre-hydration script in `RootLayout` `<head>` sets `.dark` on `<html>` before first paint.
- **SSR Compatibility**:
  - Do not branch initial component DOM tree structure on `typeof window`, `localStorage`, or non-deterministic locale dates during first render.
  - Guard client-only UI indicators (theme icons, local timestamps) with post-mount effects so server HTML and first-pass client DOM match identically.
