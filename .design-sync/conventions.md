## How to build with CivCon UI

CivCon UI is the component library of Civcon Office, a UK construction-procurement app
(projects → requisitions → purchase orders → suppliers). It is shadcn/ui (new-york) on
Radix primitives, restyled onto an azure-and-slate token palette, plus a set of
CivCon-specific components (status badges, approval stepper, responsive tables).

### Wrapping and setup

Every screen must be wrapped in the theme provider, and anything tooltip-based in the
tooltip provider. Without `ThemeProvider` the `.dark` class is never applied and dark mode
silently does nothing; without `TooltipProvider`, `Tooltip`, `HelpTooltip`,
`StatusBadgeWithHelp` and `PerformanceBadge` render their trigger but throw on open.

```jsx
const { ThemeProvider, TooltipProvider, Button, Card, CardHeader, CardTitle } = window.CivconUI;

<ThemeProvider>
  <TooltipProvider>
    {/* your screen */}
  </TooltipProvider>
</ThemeProvider>
```

`Sidebar` needs a third wrapper of its own: `SidebarProvider` supplies `--sidebar-width`
and the collapse state, and `Sidebar` must be inside it. `Toaster` needs no wrapper but
only renders toasts pushed through the `useToast` store.

### The styling idiom: Tailwind utilities over semantic tokens

Style your own layout with **Tailwind utility classes**, and reach for the *semantic*
colour names rather than raw palette steps — they are what carry the brand and what flips
correctly in dark mode. `bg-slate-100` is a literal grey forever; `bg-muted` is the DS's
grey and becomes a dark surface under `.dark`.

| Family | Names available |
|---|---|
| Surfaces | `bg-background` `bg-card` `bg-popover` `bg-muted` `bg-secondary` `bg-accent` `bg-surface` `bg-surface-elevated` `bg-surface-sunken` |
| Text | `text-foreground` `text-muted-foreground` `text-card-foreground` `text-primary` `text-primary-foreground` `text-destructive` `text-success` `text-warning` |
| Brand | `bg-primary` `text-primary` `border-primary` `bg-brand-accent` `text-brand-accent` (azure `--primary`, teal `--brand-accent`) |
| Status | `bg-success` `bg-warning` `bg-destructive` and their `-foreground` pairs |
| Lines | `border-border` `border-input` `ring-ring` (plain `border` already resolves to the DS border colour) |
| Radius | `rounded-sm` `rounded-md` `rounded-lg` — mapped to `--radius-sm` / `--radius` / `--radius-lg` (10px system), not Tailwind defaults |
| Shadow | `shadow-sm` `shadow-md` `shadow-lg` — mapped to the DS `--shadow-*` ramp |
| Charts | `text-chart-1` … `text-chart-5`, or `hsl(var(--chart-1))` in Recharts props |
| Sidebar | `bg-sidebar` `text-sidebar-foreground` `bg-sidebar-accent` `border-sidebar-border` |

Everything else is stock Tailwind (`flex`, `grid grid-cols-3`, `gap-4`, `p-6`,
`text-sm`, `sm:` `md:` `lg:` prefixes, `hover:` / `focus-visible:` / `disabled:` /
`dark:` states). Stick to the standard scale — **arbitrary-value classes such as
`w-[380px]` or `text-[13px]` are not compiled into the shipped stylesheet and will do
nothing.** Use `w-96`, `max-w-sm`, `text-sm` instead.

Component variants come from props, never from restyling: `Button` has
`variant="default | secondary | outline | ghost | link | ios | success | warn | destructive"`
and `size="sm | default | lg | xl | icon"`. Prefer a variant over your own classes;
`className` is for layout (width, margin, grid placement), not for repainting a component.

### Where the truth lives

- `_ds/<folder>/styles.css` and the files it `@import`s — the whole compiled stylesheet,
  including every token definition in `:root` and `.dark`. Read it before inventing a colour.
- `components/<group>/<Name>/<Name>.prompt.md` — usage and examples per component.
- `components/<group>/<Name>/<Name>.d.ts` — the real prop contract (`<Name>Props`).
- `guidelines/docs/design.md` — the team's own design notes.

Components are grouped as `actions`, `forms`, `data-display`, `feedback`, `overlays`,
`navigation`, `layout`. Compound components are flat sibling exports, not dotted members:
it is `DialogContent`, `CardHeader`, `TableRow`, `SelectTrigger` — all on
`window.CivconUI` — never `Dialog.Content`.

### Domain components

`StatusBadge` takes a real workflow status, not free text:
`type="requisition"` with `pending | approved | contracts_approved | financial_controller_approved | rejected | cancelled | processing | processed | completed`,
or `type="purchase_order"` with `draft | issued | confirmed | delivered | completed | cancelled | on_hold`.
It renders its own label, icon and colour — never hand-colour a status chip.
`ApprovalStepper` renders the Contracts → Financial Controller → Finance approval flow.
`WorksTypeBadge` accepts `"ce"` or `"normal_works"`.

### An idiomatic screen fragment

```jsx
const { Card, CardHeader, CardTitle, CardDescription, CardContent, StatusBadge, Button } = window.CivconUI;

<div className="grid gap-4 md:grid-cols-2">
  <Card>
    <CardHeader className="flex-row items-start justify-between space-y-0">
      <div className="space-y-1.5">
        <CardTitle>PO-1187 — Hanson Aggregates</CardTitle>
        <CardDescription>Ravenswood Viaduct · Depot 3</CardDescription>
      </div>
      <StatusBadge status="issued" type="purchase_order" />
    </CardHeader>
    <CardContent className="flex items-center justify-between text-sm text-muted-foreground">
      <span>£18,420.00 · delivery 21 May</span>
      <Button size="sm" variant="outline">Download PDF</Button>
    </CardContent>
  </Card>
</div>
```
