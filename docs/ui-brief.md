# Pushr Dashboard — UI Design Brief (`ui-v2`)

> **Skill Grounding Note**:
> - **UI UX Pro Max**: Applied from the installed global skill (`ui-pro-max/SKILL.md` and `uipro-cli@2.2.3` scripts/datasets: `styles.csv`, `colors.csv`, `typography.csv`, `ux-guidelines.csv`, `stacks/react.csv`, `react-performance.csv`).
> - **React Skill**: No standalone `react` `SKILL.md` is installed in the workspace, global skills directories, or marketplace. Architecture and performance rules below explicitly apply the 53 React stack rules (`stacks/react.csv`) and 44 React performance rules (`react-performance.csv`) bundled in `uipro-cli`, combined with the task's strict React constraints.

---

## 1. Aesthetic Direction

Pushr is a **calm ops control room for a PaaS**—dense, precise, quiet, and confident. Every view prioritizes operational signal (release SHAs, rollout pipeline stage, config versions, and live log streams) framed by crisp `1px` hairlines and warm neutral surfaces rather than decorative color blocks or shadows. The interface adapts the disciplined clarity and keyboard-first ergonomics of Linear, Railway, Vercel, and Grafana without copying their palettes or chrome.

---

## 2. Design Tokens

All tokens are defined as semantic CSS custom properties on `:root` (warm graphite dark default) and `[data-theme="light"]`, mapped directly in `tailwind.config.js`.

### Color System (Single Accent + Desaturated Semantics, WCAG AA Verified)

**Warm Graphite Dark (Default)**
| Token | Hex | Role & Contrast |
|---|---|---|
| `--bg-canvas` | `#111110` | Application canvas (warm obsidian graphite) |
| `--bg-surface` | `#171715` | Primary panels, rail, table background |
| `--bg-elevated` | `#1F1F1C` | Active rows, hover surfaces, table headers, modals |
| `--bg-inset` | `#0D0D0B` | Terminal buffer, code blocks, input wells |
| `--border-default` | `#2B2B27` | Standard `1px` structural hairline |
| `--border-strong` | `#3D3D37` | Hover border, interactive control boundary |
| `--text-primary` | `#ECEBE7` | Primary headings, table cells (`15.84:1` on canvas) |
| `--text-secondary` | `#9C9A92` | Secondary labels, metadata (`6.37:1` on surface) |
| `--text-muted` | `#828078` | Timestamps, table headers (`4.54:1` on surface) |
| `--accent` | `#E58A4E` | **Single accent (Copper/Amber)**: primary CTAs, active rail indicator, focus highlights (`6.90:1` on surface; `#111110` button text `7.27:1`) |
| `--accent-hover` | `#ED9B63` | Primary button hover state |
| `--accent-subtle` | `rgba(229, 138, 78, 0.12)` | Active selection wash (low saturation) |
| `--status-success` | `#56AD77` | Desaturated sage green — live/current/healthy (`6.53:1`) |
| `--status-warn` | `#D49A45` | Desaturated ochre — deploying/building/rollback caution (`7.27:1`) |
| `--status-error` | `#DC6B6B` | Desaturated crimson — failed rollout/OOM/validation (`5.44:1`) |
| `--status-info` | `#6B9FD1` | Desaturated steel blue — queued/metadata/SSH-style refs (`6.42:1`) |

**Warm Paper Light (`[data-theme="light"]`)**
| Token | Hex | Role & Contrast |
|---|---|---|
| `--bg-canvas` | `#F6F6F3` | Warm architectural paper background |
| `--bg-surface` | `#FFFFFF` | Panels, rail, tables |
| `--bg-elevated` | `#EEEEEA` | Table headers, hover rows, input surfaces |
| `--bg-inset` | `#F2F2EE` | Code snippets, terminal inset |
| `--border-default` | `#DEDED8` | `1px` hairline border |
| `--border-strong` | `#C4C4BC` | Control borders, focus contrast |
| `--text-primary` | `#181816` | Primary text (`16.42:1` on canvas) |
| `--text-secondary` | `#5E5C56` | Secondary labels (`6.69:1` on surface) |
| `--text-muted` | `#6E6C65` | Captions, table column headers (`4.95:1` on surface) |
| `--accent` | `#B35315` | **Single accent (Burnt Copper)**: CTAs with `#FFFFFF` text (`5.04:1`) |
| `--accent-hover` | `#9A450F` | Primary CTA hover |
| `--accent-subtle` | `rgba(179, 83, 21, 0.09)` | Active indicator tint |
| `--status-success` | `#2B7246` | Desaturated forest green (`5.84:1`) |
| `--status-warn` | `#8E5F10` | Desaturated amber (`5.53:1`) |
| `--status-error` | `#AD3434` | Desaturated red (`6.33:1`) |
| `--status-info` | `#35628C` | Desaturated slate blue (`6.41:1`) |

### Typography (Self-Hosted via `@fontsource`, Zero CDN)
- **UI Sans**: `@fontsource/ibm-plex-sans` (`400`, `500`, `600`, `700`) — crisp engineering legibility with neutral geometric warmth, avoiding Inter/system-default sameness.
- **Data Monospace**: `@fontsource/ibm-plex-mono` (`400`, `500`, `600`) — used strictly for commit SHAs, release IDs, subdomain URLs, Kubernetes namespaces, env keys, and log output, paired with `tabular-nums`.

**Type Scale**
| Role | Size / Line-Height | Weight | Tracking |
|---|---|---|---|
| Page Title | `18px / 24px` (`1.125rem`) | `600` | `-0.015em` |
| Section Heading | `14px / 20px` (`0.875rem`) | `600` | `-0.01em` |
| Body / Table Cell | `13px / 18px` (`0.8125rem`) | `400–500` | `0` |
| Dense Mono Data | `12px / 16px` (`0.75rem`) | `400–500` | `0` |
| Micro Label / Table Header | `11px / 14px` (`0.6875rem`) | `600` | `0.04em` uppercase |

### Spacing, Radius, Borders & Elevation
- **Spacing scale**: Strict `4px` base grid (`4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `32px`). Dense table rows use `py-2.5 px-3.5` (`40px–44px` height).
- **Border radius**: Small, technical radii only (`--radius-sm: 2px`, `--radius-md: 4px`, `--radius-lg: 6px`). **Zero `rounded-2xl` cards** and **zero pill-everything styling** (status chips use `2px`–`4px` crisp tags; only status indicator dots `6px` are circular).
- **Borders & elevation**: Hierarchy relies on `1px solid var(--border-default)` and tonal stepping (`canvas` → `surface` → `elevated`) with **zero drop shadows** on panels/cards/tables. Floating overlays (confirm modals, `Ctrl+K` command palette) use `1px solid var(--border-strong)` plus a flat dimmed backdrop (`rgba(0,0,0,0.65)`).

---

## 3. Layout Architecture

- **Desktop (`>= 1024px`)**: Persistent `224px` **Left Navigation Rail** (Brand mark, Workspace context `k3d-pushr`, Navigation links: `Applications`, `New App`, `Command Palette (Ctrl+K)`, theme toggle, and signed-in operator footer) + **Top Breadcrumb Bar** (`48px` height with breadcrumb trail, active route context, and global quick-search trigger) + scrollable `max-w-[1360px]` main workspace.
- **Mobile (`375px–1023px`)**: Compact `48px` top header with slide-over navigation drawer button, breadcrumbs, and theme switch. Data tables gracefully collapse into structured stacked rows (`<dl>` / grouped blocks) with zero horizontal page overflow.
- **Primary Views**:
  - `/login` & `/register`: Asymmetric technical auth layout (left: concise control-plane pipeline summary + keyboard-first credentials form on right; zero centered hero fluff).
  - `/apps`: Dense applications table (App Slug, Live Endpoint + Copy, Status dot + label, Current SHA chip, Config `vN`, Last Deployed relative time, Quick Actions) with filter bar (`All`, `Deployed`, `Deploying`, `Failed`) and `/` search focus.
  - `/apps/new`: Clean step-by-step Create App view (and quick modal trigger if needed) revealing copyable `git remote add pushr` and `git push pushr main` blocks plus one-time push token.
  - `/apps/:slug` (sub-views / tabs routed cleanly):
    - **Releases**: Vertical release timeline rail showing SHA chip, commit timestamp, 4-stage pipeline strip (`queued` → `building` → `deploying` → `live`), inline failure reason block on failed releases, `current` / `superseded` badges, and rollback trigger.
    - **Logs**: Split/toggleable Build Logs (per release) and Live Runtime Pod Logs (`kubectl logs -f`) in a monospace terminal with line numbers, ANSI SGR color parsing, follow/pause toggle, filter/search, copy/download, SSE connection indicator (`connected` / `reconnecting` / `closed`), and windowed virtualization when log buffers grow large.
    - **Environment**: Tabular key/value secret editor with per-row mask/reveal toggle (for locally staged or freshly entered edits and masked server keys), inline add/remove rows, sticky unsaved-changes bar displaying active `configVersion` and explicit save notice (`"Saving will create release vN and trigger a zero-downtime rollout"`).
    - **Overview / Settings**: Namespace details (`apps-<slug>`), endpoint URL, enforced Kubernetes PodSecurity & NetworkPolicy summary, and deployment controls.

---

## 4. Why This Is Not Generic

1. **Warm Graphite + Burnt Copper (Zero Purple/Neon AI Slop)**: Replaces overused `#0f172a` + `#8b5cf6` violet gradients with an earthy warm charcoal surface palette (`#111110` / `#171715`) and a single muted copper operator accent (`#E58A4E`), paired with desaturated semantic status tones (`#56AD77`, `#D49A45`, `#DC6B6B`).
2. **Dense Tabular Information Architecture Over Card Grids**: Applications, environment variables, and release pipelines render as high-density tables and vertical timeline rails with `tabular-nums`, letting engineers scan 10+ services or deployments at once rather than scrolling identical padded `rounded-2xl` boxes.
3. **Self-Hosted IBM Plex Sans + IBM Plex Mono**: Ships `@fontsource/ibm-plex-sans` and `@fontsource/ibm-plex-mono` directly in the Vite bundle (no Google Fonts CDN dependency), pairing unmistakable technical typography with strict alignment (`4px` grid, `2px–6px` crisp corners, `1px` hairlines, zero drop shadows).
4. **Pipeline-Aware Vertical Release Rail & Destructive Rollback Diff**: Instead of a flat CRUD table, each release visualizes the exact control-plane state machine (`queued → building → deploying → live`), surfaces failed rollout probe diagnostics inline, and displays a concrete `from SHA/config → to SHA/config` diff inside the rollback confirmation dialog.
5. **Real Operational Feedback Without Chrome Cheerfulness**: Every screen uses literal, diagnostic copy (`"Rollout failed: readiness probe timed out"`, `"Connected to SSE stream"`, `"Saving will create release v3"`), skeleton rows shaped like the actual table/timeline, actionable empty states with exact `git` / `pushr` commands, and zero fake charts or synthetic metrics.

---

## 5. Planned React Architecture (Frontend-Only, Backend Untouched)

- `src/lib/api.js`: Fetch wrapper attaching JWT `Authorization` header, uniform JSON/error parsing, and centralized `401` session expiration handling.
- `src/lib/auth.js`: Token persistence helpers (`pushr_token` storage key preserved for compatibility).
- `src/lib/format.js`: Relative time formatting, SHA truncation, ANSI SGR escape-to-span parser, and error normalization.
- `src/context/AuthContext.jsx` & `src/context/ThemeContext.jsx`: Separated contexts (`useMemo` memoized values per React stack guidelines) handling JWT auth state and dark/light `data-theme` persistence.
- `src/hooks/`: `useApps.js`, `useReleases.js`, `useConfig.js`, `useEventSource.js` (authenticated fetch-based SSE reader with exponential backoff reconnect and `AbortController` cleanup), `useLogs.js`, `usePolling.js`.
- `src/pages/`: `LoginPage.jsx`, `AppsListPage.jsx`, `CreateAppPage.jsx`, `AppDetailPage.jsx` (all modular, `<= 250` lines per file).
- `src/components/`: `AppShell.jsx` (left rail + breadcrumb top bar), `ErrorBoundary.jsx`, `CommandPalette.jsx` (`Ctrl+K`), `AppsTable.jsx`, `ReleaseTimeline.jsx`, `LogViewer.jsx` (virtualized windowed list + ANSI support), `EnvEditor.jsx`, `RollbackDialog.jsx`, `StatusBadge.jsx`, `Skeletons.jsx`.
- All existing `apps/dashboard/test-dashboard-e2e.mjs` user flows and `data-testid` / accessible selectors preserved or cleanly mapped and documented.
