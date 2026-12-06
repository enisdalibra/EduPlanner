# EduPlanner Design System

This document is the authoritative design guide for EduPlanner. EduPlanner is an
offline-first teacher workspace built with React, TypeScript, Tailwind CSS 4,
and the Shadcn `base-vega` (`b1Z5baiEa`) design system on top of `@base-ui/react`
(see [ADR-0005](docs/adr/0005-shadcn-base-vega-offline-design-system.md)).

The original Vanilla JavaScript and CDN-based prototype is preserved only as
historical context in
[docs/archive/legacy-design-prototype.md](docs/archive/legacy-design-prototype.md).
Do not copy implementation patterns, colors, or utility classes from that
archive into production code.

## Current implementation

| Concern | Current source of truth |
| --- | --- |
| Application framework | React 19 and TypeScript |
| Build and development | Vite 8 with `vite-plugin-pwa` |
| Styling | Tailwind CSS 4 through `@tailwindcss/vite` |
| Component preset | Shadcn `base-vega` (`b1Z5baiEa`) over `@base-ui/react` (`components.json`) |
| Design tokens and shared CSS | `src/index.css` |
| UI primitives | `src/components/ui/` |
| Shared page widgets | `src/components/shared/` (`PageHeader`, `SyncIndicator`, `TimeTrackerWidget`) |
| App shell and navigation | `src/components/layout/` (`AppLayout`, `Sidebar`, `Topbar`, `navigation.ts`) |
| Routes and lazy loading | `src/App.tsx` |
| Theme behavior | `src/hooks/useTheme.tsx` |
| Typography | Local `@fontsource-variable/geist` and `@fontsource-variable/geist-mono` imported in `src/main.tsx` |
| Icons | Tree-shaken inline SVGs imported directly from `lucide-react` |
| User-facing language | `src/hooks/dict.ts` through `useTranslation()` |

New pages must be `.tsx` components integrated into the current layout and route
tree. Do not add:

- standalone feature HTML files or inline Tailwind Play CDN configuration;
- remote Google Fonts or external icon stylesheets (violates offline-first and CSP `font-src 'self' data:`);
- Material Symbols icon fonts or custom font subsetting pipelines;
- legacy CSS classes (`.panel`, `.panel-lg`, `.btn-*`, `.table-wrapper`, `.nav-item-active`, `.page-title`, `.page-description`);
- hardcoded `*-gray-*` or `*-slate-*` Tailwind palette classes, `#6246ea` purple accents, or colored glow shadows;
- per-page stylesheets that duplicate shared tokens; or
- direct `localStorage` theme manipulation.

## Application structure

The preferred implementation path is:

```text
route-level feature view
        |
        +--> shared layout (AppLayout, PageHeader) and UI primitives (src/components/ui/)
        |
        +--> feature hook
                |
                +--> feature API or service
                        |
                        +--> Dexie / IndexedDB
```

Views coordinate display and user interaction. Put reusable stateful behavior in
hooks and mutations in feature APIs or services. Multi-table and destructive
changes must use Dexie transactions.

### App shell and full-screen routes

- Standard routes render inside `AppLayout`, which pairs a collapsible Shadcn
  `Sidebar` (`variant="inset"`, icon-rail collapse on desktop, `Sheet` drawer on
  mobile) with a sticky `Topbar` showing a dynamic route `Breadcrumb`,
  `SyncIndicator`, and `TimeTrackerWidget`.
- Sidebar navigation is grouped semantically into **Ringkasan**, **Akademik**,
  and **Pengajaran** (`src/components/layout/navigation.ts`), with `Pengaturan`,
  `Tentang`, teacher profile + theme switcher, and a calm offline status badge
  (no `animate-pulse`) in the sidebar footer.
- Route-level features are registered lazily in `src/App.tsx`.
- Full-screen experiences (`PresentationView`, `QuizView`, `MaterialReadView`,
  `MaterialEditView`, `JournalEditView`, `EvaluationEditView`) intentionally
  live outside `AppLayout` while keeping their **UI Chrome** aligned with
  `base-vega` tokens and primitives.

## Tokens and themes

All surfaces, text, borders, and interactive states must use the `oklch`
semantic tokens defined in `src/index.css` (Shadcn `base-vega` preset
`b1Z5baiEa`, base `neutral`, `menuAccent: bold`).

### Core semantic tokens

| Token | Light (`:root`) | Dark (`.dark`) | Purpose |
| --- | --- | --- | --- |
| `--background` | `oklch(1 0 0)` | `oklch(0.145 0 0)` | Main canvas surface |
| `--foreground` | `oklch(0.145 0 0)` | `oklch(0.985 0 0)` | Primary body and heading text |
| `--card` | `oklch(1 0 0)` | `oklch(0.205 0 0)` | Cards, panels, and table shells |
| `--popover` | `oklch(1 0 0)` | `oklch(0.205 0 0)` | Popovers, menus, and toasts |
| `--primary` | `oklch(0.488 0.243 264.376)` | `oklch(0.488 0.243 264.376)` | Cobalt blue primary actions, active states, links |
| `--secondary` | `oklch(0.967 0.001 286.375)` | `oklch(0.274 0.006 286.033)` | Subtle secondary fills and buttons |
| `--muted` | `oklch(0.97 0 0)` | `oklch(0.269 0 0)` | Muted surfaces and table headers |
| `--muted-foreground` | `oklch(0.556 0 0)` | `oklch(0.708 0 0)` | Secondary descriptions, captions, metadata |
| `--destructive` | `oklch(0.577 0.245 27.325)` | `oklch(0.704 0.191 22.216)` | Destructive actions and errors |
| `--border` / `--input` | `oklch(0.922 0 0)` | `oklch(1 0 0 / 10%)` / `15%` | Hairline borders and form inputs |
| `--ring` | `oklch(0.708 0 0)` | `oklch(0.556 0 0)` | Keyboard focus ring |

### Domain and data-visualization tokens

- `--success` / `--success-foreground` and `--warning` / `--warning-foreground`:
  calm `oklch` domain tokens reserved for academic status indicators (attendance
  states, KKM thresholds, and toast feedback).
- `--chart-1` through `--chart-5`: cobalt blue ramp for Recharts visualizations
  through `ChartContainer`.
- `--sidebar-*`: dedicated surface, foreground, accent, and border tokens for
  the inset sidebar.
- PWA manifest and HTML metadata use `#1447E6` (`theme_color`) and `#FFFFFF`
  (`background_color`), verified by `scripts/check-offline-build.mjs`.

Dark mode is controlled exclusively through `ThemeProvider` and `useTheme()`
(`light`, `dark`, `system`, persisted under `ais-theme`). Never read or write
the obsolete key `darkMode`. Because semantic tokens adapt automatically across
`:root` and `.dark`, prefer semantic utilities (`bg-card`, `text-foreground`,
`text-muted-foreground`, `border-border`) over manual `dark:bg-gray-*` pairs.

## Typography and icons

### Typography

- `Geist Variable` (`--font-sans`, `--font-heading`) and `Geist Mono Variable`
  (`--font-mono`) are bundled locally via `@fontsource-variable/geist` and
  `@fontsource-variable/geist-mono` and precached by Workbox. Never add remote
  font requests.
- Use `PageHeader` (`src/components/shared/PageHeader.tsx`) for standard route
  headings and descriptions instead of ad-hoc heading wrappers.
- Use `font-mono` for identifiers, filenames, keyboard shortcuts (`Kbd`), or
  code values, and `tabular-nums` for KPI counters, scores, percentages, timers,
  and table numbers so digits align vertically.

### Icons

- Import icons directly from `lucide-react` (e.g., `import { Plus, Save } from "lucide-react"`).
- Default icon sizing inside controls is `size-4` (handled automatically by
  `Button`, `SidebarMenuButton`, and menu items); use `size-3.5` for dense
  metadata or `size-5`–`size-6` for empty-state badges.
- Mark decorative icons next to visible text with `aria-hidden="true"`. Icon-only
  buttons must always provide an accessible name via `aria-label` (and matching
  tooltip/title when helpful).

## Shape and spacing

EduPlanner uses the `base-vega` radius scale rooted at `--radius: 0.875rem`
(`14px`), giving structured, crisp surfaces rather than oversized pills:

| Element | Preferred primitive / radius |
| --- | --- |
| Buttons and inputs | `Button`, `Input`, `Select` (`rounded-md` / `rounded-lg`) |
| Badges and status chips | `Badge` (`rounded-md` or compact pill where semantically appropriate) |
| Cards, KPI tiles, and panels | `Card` (`rounded-xl`, hairline `border-border`, neutral background) |
| Dialogs and sheets | `Dialog`, `AlertDialog`, `Sheet` (`rounded-xl` / edge-anchored) |
| Data tables | `Table` wrapped in a `Card` or `rounded-xl border border-border bg-card` container |
| Media and thumbnails | `rounded-lg` |

Do not use `rounded-3xl` cards, `rounded-full` primary action buttons,
gradient-filled KPI cards, or colored glow shadows (`shadow-primary/*`,
`shadow-danger/*`).

## Layering

Use this z-index order:

| Layer | Token |
| --- | --- |
| Base content | `z-0` |
| Sticky table content | `z-10` |
| Sidebar | `z-30` |
| Header (`Topbar`) | `z-40` |
| Dropdown, popover, or select | `z-50` |
| Dialog or modal | `z-[60]` |
| Toast (`Toaster`) | `z-[70]` |
| Tooltip | `z-[80]` |

Avoid arbitrary higher values. Fix portal ownership when a component appears
below the wrong layer.

## Components

### Buttons

Use `src/components/ui/button.tsx` (`variant`: `default`, `secondary`,
`outline`, `ghost`, `destructive`, `success`, `warning`, `link`; `size`:
`xs`, `sm`, `default`, `lg`, `icon`, `icon-xs`, `icon-sm`, `icon-lg`).

Buttons must:

- have a clear text label or an accessible name;
- show a disabled/loading state (`aria-busy` + `Loader2` with `motion-safe:animate-spin`) during asynchronous writes;
- avoid duplicate submissions; and
- preserve visible keyboard focus (`focus-visible:ring`).

Destructive actions require `variant="destructive"` and an explicit
`AlertDialog` confirmation (never `window.confirm()`) when data cannot be
recovered.

### Cards, KPIs, and charts

- Use `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, and
  `CardFooter` (`src/components/ui/card.tsx`) for neutral content containers and
  KPI summary cards.
- Render Recharts visualizations inside `ChartContainer` with `ChartTooltip` /
  `ChartTooltipContent` (`src/components/ui/chart.tsx`) bound to `--chart-1..5`
  tokens so charts adapt cleanly to light and dark modes.

### Forms and dialogs

Use the shared `Input`, `Textarea`, `Label`, `Select`, `Checkbox`, `Switch`,
`DatePicker`, `TimePicker`, `Dialog`, and `AlertDialog` primitives.

Dialogs must provide:

- a descriptive `DialogTitle` (and `DialogDescription` when helpful);
- keyboard focus management through the `@base-ui/react` primitive;
- a clear cancel path;
- an explicit destructive-action label when applicable; and
- a scrollable content region when the viewport is constrained.

### Tables

Use `src/components/ui/table.tsx` inside a bordered, overflow-safe container
(`rounded-xl border border-border bg-card`). Preserve readable headers,
keyboard access, and horizontal scrolling on narrow screens. Keep
`@tanstack/react-virtual` for large interactive collections (such as student
rosters and gradebooks).

### Empty, loading, and error states

Every data-dependent page must distinguish:

- loading (`Skeleton` or centered `Loader2` with `motion-safe:animate-spin`);
- empty but valid (calm neutral empty state with clear next action);
- error (`Alert` / `ErrorBoundary` with safe recovery message); and
- populated states.

Do not render an empty list as if loading had silently failed. Error messages
must not include student names, note contents, backups, or other sensitive data.

### Toasts

Use `sonner` through the shared `Toaster` in `src/components/ui/sonner.tsx`
(mounted once in `AppLayout`). Toasts confirm results or provide a next action
and must not expose sensitive record content.

### Full-screen reading, presentation, quiz, and Hybrid Document Editor

Follow the canonical domain terminology in [GLOSSARY.md](GLOSSARY.md) and the
behavioral contracts in [ADR-0001](docs/adr/0001-offline-mermaid-rendering.md)
through [ADR-0004](docs/adr/0004-hybrid-document-editor.md):

- **Content Viewport** vs **UI Chrome**: **Content Zoom** (`ContentZoomControls`
  + `.content-zoom-viewport`) scales only the **Content Viewport** without
  scaling **UI Chrome** (headers, toolbars, presentation HUD, or modals).
- **Document Editor**: supports **Visual Mode** (lazy-loaded TipTap engine),
  **Markdown Source Mode**, and live preview with a fixed **Formatting Toolbar**
  and **Local Image Asset** insertion (`asset://<uuid>` **Asset Reference**).
- **Mermaid surfaces**: diagrams render 100% offline via `mermaidRenderer.ts`
  and open in the native `<dialog>` `MermaidLightbox` using semantic tokens.

## Responsive behavior

The desktop layout uses the collapsible inset `Sidebar` and `Topbar`. Mobile
behavior switches sidebar navigation to a `Sheet` drawer and keeps primary
actions accessible without hover.

Verify changes across:

- a narrow mobile viewport;
- a tablet-width viewport;
- the standard desktop layout (expanded and icon-rail sidebar);
- browser zoom at 200%; and
- long Indonesian and English labels.

Avoid fixed widths that force important controls off-screen.

## Accessibility

All changes must maintain:

- semantic headings in logical order;
- explicit labels for form controls;
- accessible names for icon-only buttons;
- visible keyboard focus;
- keyboard-operable menus, popovers, and dialogs;
- sufficient color contrast in both light and dark themes;
- text or icons in addition to color for status;
- reduced-motion compliance (`motion-safe:` / `prefers-reduced-motion`); and
- meaningful loading and error announcements.

## Internationalization

Every user-facing string must have matching Indonesian and English entries in
`src/hooks/dict.ts` and must be accessed through `useTranslation()`.

Do not hardcode user-facing strings in React views, including buttons, labels,
placeholders, empty states, dialogs, toasts, tooltips, and accessible names.
User-authored content is displayed as entered and is not translated.

## Privacy and content safety

Use synthetic data in tests, examples, and screenshots:

- `Siswa Contoh 01`;
- NIS `DEMO-0001`; and
- `Kelas Demo A`.

Never add real educational records, browser-profile screenshots, backups, or
partially anonymized production fixtures.

External Markdown images must continue to use explicit HTTPS consent controls
and `no-referrer`. Do not bypass content sanitization or CSP protections.

For destructive restore or data-deletion experiences:

- show what will change without displaying unnecessary record contents;
- require explicit confirmation (`AlertDialog`);
- preserve transactional behavior; and
- describe recovery limits accurately.

## Review checklist

Before completing a UI change, verify:

- [ ] The feature is a React/TypeScript component integrated with current routes.
- [ ] `base-vega` `oklch` tokens, `lucide-react` icons, and `src/components/ui/` primitives are reused (no `*-gray-*`, `#6246ea`, `rounded-3xl`, or legacy CSS classes).
- [ ] Light, dark, and system themes remain usable.
- [ ] Indonesian and English strings are both present in `src/hooks/dict.ts`.
- [ ] Loading, empty, error, and populated states are handled.
- [ ] Keyboard navigation, `AlertDialog` confirmations, and visible focus work.
- [ ] Mobile, desktop (expanded + collapsed sidebar), and 200% zoom layouts remain usable.
- [ ] No sensitive or production-derived data is present.
- [ ] Offline behavior, CSP compliance, and bundle budgets pass `npm run build`.
- [ ] Data mutations use the appropriate feature API/service and transaction.
