# Civcon Office — UX/UI Redesign Plan

---

## Context

Civcon Office is a construction procurement system (React + Vite, shadcn/ui + Tailwind, wouter routing, TanStack Query, 16 pages). A recent 4-phase mobile/tablet responsive sweep gave it a solid foundation: CSS-variable design tokens, 44px touch targets, a `ResponsiveTable`, safe-area handling. **All animations are globally disabled for 60fps.**

The goal is to **improve the entire UX drastically** without slowing it down. Clarified intent:

- **Scope:** all four — visual refresh + workflow/friction reduction + navigation/IA + consistency cleanup.
- **"Don't slow it down" means all three:** keep runtime fast (60fps, no jank, no added latency), keep dev velocity high (incremental, no big-bang rewrite), and make user tasks faster (fewer steps).
- **Context:** desktop and mobile/tablet matter **equally**.
- **Visual appetite:** **bold restyle** — a meaningfully new visual identity is welcome, including enabling dark mode.

The tension to manage: *bold* visual change + *zero* perf regression + *incremental* delivery. The strategy resolves this by being **foundation-first** — change shared tokens and primitives once, and the restyle propagates to every page for free, with no per-page animation cost.

### Problems this addresses (from codebase exploration)
- **Flat, generic look** — single blue, flat off-white, inconsistent card/shadow treatment, hardcoded grays (`text-gray-500`) bypassing semantic tokens.
- **Workflow opacity** — the 3-stage approval chain (Contracts Manager → Financial Controller → Finance) has no inline progress indicator; users can't tell what stage a requisition is at or what's next.
- **No bulk actions** on requisitions (orders already has multi-select email) — power users approve/email one at a time.
- **Inconsistent patterns** — pagination (requisitions) vs infinite scroll (orders/catalog); old `Table` (ProjectsTable) vs new `ResponsiveTable`; ad-hoc page headers; mixed loading/empty/error states.
- **Dashboard overload** — 6+ stacked cards, heavy vertical scroll, non-actionable alerts.
- **Dead/hidden surfaces** — `/reports` exists but isn't linked in the sidebar; dark mode is fully built but never exposed.
- **Form friction** — 2,070-line `RequisitionForm` with complex per-row combobox state; no dirty-close guard.

---

## Goals & Non-Goals

**Goals**
1. A bold, cohesive, premium visual identity applied app-wide via shared tokens/primitives.
2. Reduce clicks and cognitive load on the highest-traffic workflows (requisition create, approval, orders).
3. One consistent pattern for tables, page headers, loading/empty/error states, and list pagination.
4. Surface hidden value (reports, dark-mode toggle) and tidy the IA.
5. Zero runtime perf regression; everything ships incrementally behind small, reviewable PRs.

**Non-Goals**
- No framework/library swap (stay on shadcn/ui + Tailwind + wouter + TanStack Query).
- No backend/API redesign (additive endpoints only if a workflow needs them — e.g. bulk approve).
- No rewrite of business logic; we restyle and restructure presentation, not domain rules.
- Not re-enabling heavy/global animations — motion is added surgically and GPU-cheap only.

---

## Design Principles (the rules every change follows)

1. **Token-first, never ad-hoc.** All color/spacing/radius/elevation flows from CSS variables in `index.css` + `tailwind.config.ts`. Replace hardcoded `gray-*`/inline `style={{borderRadius}}` with semantic tokens (`bg-card`, `text-muted-foreground`, `rounded-lg`).
2. **Primitive-first.** Build the restyle into shared primitives (Card, Button, Badge, PageHeader, DataTable) so a single edit restyles every page. Pages should import primitives, not re-implement styling.
3. **Performance is a hard constraint.** No layout-thrashing animation. Motion limited to `transform`/`opacity` micro-transitions ≤150ms, respecting `prefers-reduced-motion` and the existing perf mode. No backdrop-blur on scrollable surfaces.
4. **Responsive parity.** Every primitive works at all breakpoints; 44px touch targets preserved. Desktop density and mobile card fallbacks both first-class.
5. **Incremental & reversible.** Each phase is independently shippable, committed and pushed immediately, and visually verifiable before the next begins.

---

## The Plan of Action — 5 Phases

### Phase 0 — Design Foundation (tokens + theming) — *highest leverage, do first*

This is where "bold restyle" actually happens. Changing the tokens restyles the whole app at once.

**Files:** `client/src/index.css`, `tailwind.config.ts`, `client/src/components/ui/{button,card,badge,input,select}.tsx`

1. **Refine the color system** in `index.css` `:root` and `.dark`:
   - Introduce a richer, deeper brand palette (keep blue as anchor but add a deep navy/ink for surfaces and a sharper accent for primary actions). Add `--surface`, `--surface-elevated`, and a proper neutral ramp so we stop reaching for raw `gray-*`.
   - Tune elevation tokens: define `--shadow-sm/md/lg` once; cards/dialogs reference them instead of inline `box-shadow`.
   - Tighten `--radius` system (e.g. consistent 10–12px) and expose `--radius-sm/lg`.
2. **Typography pass:** establish a clear type scale (display / heading / body / caption) as utility classes, improve heading weight/tracking, ensure the responsive scale already in `index.css` maps to it.
3. **Enable dark mode for real:** add a `ThemeProvider` (or a tiny `useTheme` hook writing `class="dark"` on `<html>` + `localStorage`). Audit `.dark` token values for contrast (WCAG AA). The toggle control is exposed in Phase 1.
4. **Restyle base primitives** (`button.tsx`, `card.tsx`, `badge.tsx`, `input.tsx`, `select.tsx`) to consume the new tokens and elevation — this is what makes the restyle "bold" while staying centralized. Keep all existing variants/props (no API breaks).

**Outcome:** the entire app looks meaningfully upgraded after this phase alone, with no page-level edits and no new runtime cost.

---

### Phase 1 — App Shell & Dashboard Restyle

**Files:** `client/src/components/layout/{MainLayout,Sidebar,Header}.tsx`, `client/src/pages/dashboard.tsx`, `client/src/components/dashboard/*`

1. **Sidebar:** modernize active/hover states using new tokens, tighten section spacing, add a subtle (cheap) active-item indicator. Add the **dark-mode toggle** and surface **Reports** in nav (IA fix).
2. **Header:** cleaner hierarchy, consistent icon-button sizing (already 44px), integrate `NotificationCenter` (currently underused) as a persistent bell with unread count.
3. **Dashboard de-clutter:** introduce a compact KPI row + a prioritized "needs attention" area. Make alert cards **actionable** (each aging/awaiting-PO item links straight into its filtered list or opens the approval dialog). Reduce vertical scroll via a responsive 2–3 column grid for secondary cards.

---

### Phase 2 — Workflow & Friction Reduction (highest user-time payoff)

**Files:** `client/src/pages/requisitions.tsx`, `client/src/components/requisitions/{RequisitionApprovalDialog,RequisitionForm}.tsx`, `client/src/pages/orders.tsx`

1. **Approval progress stepper (new primitive `ApprovalStepper`):** a compact, inline horizontal stepper showing `Pending → Contracts → Financial Controller → Finance → PO` with the current stage highlighted. Shown on requisition cards/detail and in the approval dialog so every approver knows where it is and what's next. Pure CSS, no animation cost.
2. **Bulk actions on requisitions:** add multi-select (reuse the orders page checkbox pattern) + a sticky **bulk action bar** (`BulkActionBar` primitive) for bulk approve (role-gated) and bulk email. Mirror what orders already does for email.
3. **Actionable empty states (`EmptyState` primitive):** replace "No requisitions found" dead-ends with an icon + message + primary CTA ("Create requisition" / "Clear filters").
4. **Unified filters:** add a single **"Clear all filters"** affordance and active-filter chips on requisitions and orders.
5. **RequisitionForm friction:** add a **dirty-close confirm guard** (prevent silent data loss), and surface tab-level validation errors at the top of each tab so they aren't buried. (No full rewrite of the 2,070-line file — targeted UX fixes only.)

---

### Phase 3 — Navigation / Information Architecture

**Files:** `client/src/App.tsx`, `client/src/components/layout/Sidebar.tsx`

1. **Surface Reports** in the sidebar (currently orphaned) under the appropriate section, role-gated.
2. **Quick-create affordance** — a consistent primary "New" action in the header/FAB that's context-aware per page (New Requisition, New Supplier, etc.), replacing scattered per-page header buttons.
3. **Sidebar polish** — confirm collapsible sections persist (already do via localStorage), ensure default-expanded is sensible for first-time users.

---

### Phase 4 — Consistency Cleanup (pattern unification)

**Files:** `client/src/components/dashboard/ProjectsTable.tsx`, `client/src/components/ui/responsive-table.tsx`, all `client/src/pages/*.tsx`, loading-skeleton components

1. **One table pattern:** migrate the remaining old `Table` usages (e.g. `ProjectsTable`) to `ResponsiveTable`. Audit all pages for direct `Table` imports.
2. **One page-header pattern:** introduce a `PageHeader` primitive (title + subtitle + actions slot) and adopt it across all 16 pages to kill per-page header drift.
3. **One pagination model:** standardize on a single approach (recommend infinite scroll already used by orders/catalog, OR pagination — chosen during Phase 4 kickoff) so requisitions and orders match.
4. **Token sweep:** replace hardcoded `text-gray-*`/`bg-gray-*`/inline `style` with semantic tokens across pages.
5. **Unified loading/empty/error:** standardize on the skeleton + `EmptyState` + toast/inline-error trio everywhere.

---

## New Shared Primitives (built once, reused everywhere)

| Primitive | Purpose | Where used |
|---|---|---|
| `PageHeader` | Title + subtitle + actions slot | all 16 pages |
| `ApprovalStepper` | Inline 3–5 stage approval progress | requisitions, approval dialog, dashboard |
| `BulkActionBar` | Sticky bar for multi-select bulk ops | requisitions, orders |
| `EmptyState` | Icon + message + CTA | every list/search surface |
| `ThemeProvider`/`useTheme` | Dark-mode toggle + persistence | shell |

All live under `client/src/components/ui/` (or `layout/` for shell pieces), follow existing shadcn/CVA conventions, and ship with typed props.

---

## Performance Guardrails ("don't slow it down")

- **No global animation re-enable.** Keep the existing perf posture. Any motion is opt-in, `transform`/`opacity` only, ≤150ms, gated on `prefers-reduced-motion`.
- **No new runtime cost from the restyle** — it's tokens + CSS, evaluated by the browser's style engine, not JS.
- **No backdrop-blur** on scrolling containers (keeps the existing 60fps decision intact).
- **Bulk actions / steppers are pure markup** — no polling, no extra renders beyond selection state.
- **Bundle discipline** — no new heavy deps; primitives are thin wrappers over existing Radix/Tailwind.
- **Verify after each phase** that there's no regression in interaction smoothness (manual scroll/typing check + React Query devtools for redundant fetches).

---

## Sequencing & Delivery

Phases ship in order, each as its own commit(s), **committed and pushed immediately** per project rules. Phase 0 delivers the biggest visible "wow" with the least code, so the bold restyle lands first and everything after refines it.

1. Phase 0 — tokens/theming (restyle foundation)
2. Phase 1 — shell + dashboard
3. Phase 2 — workflow/friction (stepper, bulk actions, empty states)
4. Phase 3 — IA/navigation
5. Phase 4 — consistency cleanup

Each phase is independently revertable. Pause for visual review at the end of Phase 0 and Phase 1 before continuing.

---

## Verification

- **Build & types:** `npm run build` succeeds; no new TS errors after each phase.
- **Lint:** `npm run lint` clean.
- **Visual QA:** run the app (`npm run dev`), walk the core flows at desktop + mobile widths (DevTools responsive): login → dashboard → create requisition → approve through all 3 stages → generate PO → orders bulk email. Confirm dark-mode toggle works and contrast passes.
- **Perf check:** scroll/typing smoothness on requisitions + orders lists; confirm no added network chatter via React Query devtools; confirm `prefers-reduced-motion` disables motion.
- **Consistency check:** grep for remaining `text-gray-`/`bg-gray-` and direct `Table` imports after Phase 4 to confirm the sweep is complete.

---

## Open Decisions (to confirm before/during execution)

- **Pagination model** for Phase 4 unification — infinite scroll (recommended, matches orders/catalog) vs pagination.
- **Bulk approve** may need an additive backend endpoint; confirm acceptable or keep client-side sequential calls.
- **Exact new palette** — proposed during Phase 0 for sign-off before propagating.
