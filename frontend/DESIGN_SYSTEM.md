# YINDRA Design System — Apple Liquid Glass

YINDRA uses an Apple macOS / visionOS-inspired **Liquid Glass** design language paired with ChatGPT's reading clarity and YINDRA's monochrome owl identity.

---

## 1. Visual Philosophy
- Translucent frosted glass structural containers (`backdrop-filter: blur(30px) saturate(185%)` with `-webkit-backdrop-filter` and opaque fallbacks) layered with diagonal glossy specular sheen gradients (`--glass-gloss-sheen*`) and multi-rim inset reflections (`--glass-highlight-inset`), plus `.glass-gloss-pill` for interactive capsules.
- Warm ivory ambient canvas in Light Mode (`#F3F1EC`) and deep neutral charcoal obsidian canvas in Dark Mode (`#141517`).
- Thin crisp glass borders (`rgba(255, 255, 255, 0.78)` light / `rgba(255, 255, 255, 0.14)` dark) plus soft top specular inset highlights and ambient shadows.
- Restrained near-black / charcoal ink (`#16171A` light / `#F5F5F7` dark) — avoid bright neon colors, loud purple/blue overuse, heavy dark shadows, or emoji navigation.
- **Performance rule**: Apply `backdrop-filter` selectively to structural floating glass layers (sidebar, floating header bar, prompt composer, cards, popovers, and modals) — never on every individual message row.

---

## 2. Color & Glass Tokens (`src/styles/design-tokens.css`)
- Canvas & Ink: `--canvas-bg`, `--canvas-gradient`, `--text-primary`, `--text-secondary`, `--text-muted`
- Glass Layers: `--glass-surface`, `--glass-surface-elevated`, `--glass-surface-subtle`, `--glass-active`, `--glass-hover`, `--glass-border`, `--glass-divider`, `--glass-highlight-inset`
- Glass Blur: `--blur-main` (`28px`), `--blur-secondary` (`18px`), `--glass-fallback`
- Monochrome Actions & Semantic Status: `--accent-primary`, `--accent-contrast`, `--danger`, `--status-online`, `--status-warning`
- Dual-Theme Code Blocks: `--code-bg`, `--code-header-bg`, `--code-border`, `--code-text`, `--token-*`

---

## 3. Typography & Radii
- **UI Sans**: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", Inter, system-ui, sans-serif`
- **Code & Technical Mono**: `ui-monospace, "SF Mono", JetBrains Mono, monospace`
- **Radius Hierarchy**:
  - Small controls: `12px` (`--radius-sm`)
  - Buttons / chips: `14px`–`18px` (`--radius-btn`, `--radius-pill`)
  - Cards / dialogs: `22px` (`--radius-card`)
  - Floating composer / panels: `26px` (`--radius-floating`)
  - Floating glass sidebar: `30px` (`--radius-sidebar`)

---

## 4. Reusable Glass Primitives (`src/components/glass/`)
- Structural & Interactive Primitives: `GlassCard`, `GlassButton`, `GlassInput`, `GlassSearch`, `GlassDropdown`, `GlassPopover`, `GlassModal`, `GlassTabs`, `GlassToggle`, `GlassTooltip`, `GlassToast`, `GlassLoader`
- Application Components: `GlassSidebar` (`ChatSidebar`), `GlassComposer` (`ChatInput`), `GlassModelSelector` (`ModelSelector`), `GlassMessage` (`ChatMessage`)

---

## 5. Theme & Accessibility
- Centralized provider: `src/components/providers/ThemeProvider.tsx` (`light` | `dark` | `system`) persisted under `localStorage["yindra_theme"]`.
- Respect `@media (prefers-reduced-motion: reduce)` across all transitions, blurs, ripples, and spring animations.
- Preserve deterministic SSR / client hydration (`suppressHydrationWarning` strictly on `<html>` and `<body>` for theme class and browser extensions; zero `typeof window` or locale-date mismatches inside components).
