# Lycan design system

Inspired by the calm, dark, developer-grade look of modern AI IT tools such as console.com: near-black surfaces, hairline borders, tight type and a single accent. Everything here is original (name, logo, tokens and components). No Console branding, logos or assets are used.

All tokens live in `src/app/globals.css` as CSS variables, with a full dark theme (default) and light theme. Users switch with the sun/moon button in the top bar; the choice is remembered on that device.

## Brand

- **Name:** Lycans.ai, with `.ai` in the accent colour.
- **Mark:** a crescent moon crossed by a rising green chevron (`src/components/Logo.tsx`, `public/icon.svg`).
- **Accent:** Lycan green. Dark theme `#22C55E`, light theme `#16A34A` (darker for contrast on white).

## Colour roles

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | `#07090A` | `#F7F9F8` | Page |
| `--surface` | `#111614` | `#FFFFFF` | Cards |
| `--border` | `#222B28` | `#E1E7E4` | Hairlines |
| `--text` | `#ECF2EF` | `#0B1210` | Primary text |
| `--text-muted` | `#9AA8A2` | `#4F5D57` | Secondary text |
| `--accent` | `#22C55E` | `#16A34A` | Primary actions, focus, active nav |
| `--ai` | `#5EEAD4` | `#0F766E` | Marks AI-generated content |
| `--warning` | `#FBBF24` | `#B45309` | At risk, awaiting approval, internal notes |
| `--danger` | `#F87171` | `#B91C1C` | Breach, reject, failed |

Text and background pairs target WCAG AA (4.5:1). Status is never shown by colour alone: every badge has a word.

## Type and spacing

- UI font stack: Inter / Geist / system UI. Code: JetBrains Mono / Geist Mono / system mono.
- Sizes: 12, 13, 14 (base), 16, 20, 28, 40 px. Headings use tight negative letter-spacing.
- 4 px grid: 4, 8, 12, 16, 24, 32, 48. Radii: 6 (inputs), 10 (tiles), 14 (cards), pill (buttons, badges).

## Components

| Component | Class | Notes |
|---|---|---|
| Buttons | `.btn`, `.btn-primary`, `.btn-ghost`, `.btn-danger`, `.btn-sm` | Pill shaped; primary is green |
| Card | `.card`, `.card-ai` | `.card-ai` has a green glow and marks AI surfaces |
| KPI tile | `.kpi` | Value, label, hint; whole tile is a link |
| Badge | `.badge` + `-green/-amber/-red/-blue/-ai` | Status chips, priority, SLA |
| AI marker | `<AiBadge/>` | Sparkle + "AI-generated" on every AI proposal (PRD §8) |
| Table | `.table` in `.card.card-flush` | Uppercase micro headers |
| Timeline | `.entry`, `.entry.internal`, `.entry.ai` | Ticket activity |
| Chat | `.bubble.user`, `.bubble.assistant` | Assistant |
| Steps | `.steps > .step` | Workflow visual steps |
| Code / diff | `.code`, `.diff-add`, `.diff-del` | Workflow code and diff |
| Confirm pattern | Action card with summary, inputs, approvals, Confirm/Cancel | Used for every state change (PRD §8) |

## Layout

Left navigation rail (232 px), sticky top bar with search, environment badge, theme toggle and user menu, and a right-hand context panel (360 px) on record pages. Breakpoints: 3-pane at 1280 px and up, the panel stacks below 1280 px, single column below 860 px.

## Accessibility

Visible focus rings in the accent colour, keyboard-reachable controls, `aria-current` on navigation, screen-reader table behind the chart, `prefers-reduced-motion` respected.
