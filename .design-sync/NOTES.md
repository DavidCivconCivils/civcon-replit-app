# design-sync notes — CivCon UI

Repo-specific gotchas for future syncs. Read this before re-running the sync.

## Shape

- This repo is an **application**, not a published component package: there is no
  library `dist/` and no Storybook. `shape: "package"` with a hand-written barrel
  entry (`.design-sync/entry.ts`) that re-exports every `client/src/components/ui/*.tsx`
  module plus `theme-provider` and `hooks/use-toast`. All 296 exports land on
  `window.CivconUI`; `cfg.componentSrcMap` pins the **72 root components** that get
  cards (sub-parts like `DialogContent` stay importable but get no card of their own).
- `--entry` is what makes `PKG_DIR` resolve to the repo root. Without it the converter
  looks for `node_modules/<pkg>` and dies. Keep `cfg.entry` set.
- `cfg.pkg` is `civcon-ui` — a label, not an installable package. Previews import from
  `'civcon-ui'`, which the story-imports shim redirects to `window.CivconUI`.

## Tailwind CSS is compiled by hand before every build

`client/src/index.css` is uncompiled (`@tailwind` directives). `cfg.cssEntry` points at
`.design-sync/.cache/compiled.css`, which **must be regenerated before every
`package-build.mjs` run**:

```sh
node .ds-sync/gen-vocab.mjs   # regenerates .design-sync/.cache/tw-vocabulary.txt
npx tailwindcss -c .design-sync/tailwind.sync.config.ts -i client/src/index.css -o .design-sync/.cache/compiled.css
```

- `.design-sync/tailwind.sync.config.ts` (committed) = the app's own config plus two
  extra content globs: the authored previews and the **vocabulary file**.
- The vocabulary file pre-warms ~3.4k standard Tailwind utilities. This matters beyond
  previews: **rendered designs receive only the shipped CSS**, so any utility the design
  agent reaches for must already be compiled. Without it, JIT would emit only the classes
  the app itself happens to use and agent-authored layout would silently render unstyled.
- Consequence for parallel preview waves: subagents cannot recompile the CSS (only a full
  `package-build.mjs` copies it into the bundle), so **authored previews must stick to the
  pre-warmed vocabulary — no arbitrary-value classes** (`w-[380px]`, `text-[13px]`). The
  orchestrator's own previews may use them because it rebuilds.

## Providers

`cfg.provider` = `ThemeProvider` → `TooltipProvider`. `ThemeProvider` comes from
`client/src/components/theme-provider.tsx` (exported via the barrel entry, not from `ui/`).
Anything tooltip-based renders blank without the inner `TooltipProvider`.

## Fonts

No webfonts — the DS uses the Tailwind default `font-sans` system stack (`index.css`
sets `-webkit-font-smoothing` only).

- **`[FONT_MISSING] "Cambria"` is expected and benign.** It comes from Tailwind's default
  `font-serif` stack (`ui-serif, Georgia, Cambria, "Times New Roman", Times, serif`), which
  the vocabulary pre-warm compiles into the shipped CSS even though nothing in the app uses
  `font-serif`. Cambria is a system font, so there is no woff2 to ship and `cfg.extraFonts`
  is not the answer — the DS pane substituting a system serif is correct. (An earlier note
  here said `[FONT_MISSING]` was not expected; that predated the vocabulary file.)
- A `[FONT_MISSING]` naming anything *other* than a system-stack fallback IS new — that
  would mean a real webfont was added to `index.css`.

## Known render warns

- `Toggle` — the **default** variant is `bg-transparent` with styling only on hover and
  `data-[state=on]`, and its pressed fill is `bg-accent` (`214 28% 93%`), which is
  effectively invisible on white. A default-variant Toggle renders as bare text in either
  state and reads as `[RENDER_BLANK]` / `[RENDER_THIN]`. Previews use `variant="outline"`.
  The same trap applies to any ghost-family component.
- `Skeleton`, `LoadingSkeleton`, `LoadingCardGrid`, `LoadingCommandList`, `LoadingMenuList`,
  `LoadingSelectTrigger`, `LoadingTableRows` — deliberately low-contrast placeholders.
  Thin/low-ink warnings on these are expected; grade on placeholder shape and proportion.
- `Separator`, `AspectRatio` — render no ink of their own. Previews supply surrounding
  content; a thin warning here is the component being what it is.
- `HelpTooltip`, `PerformanceBadge`, `StatusBadgeWithHelp` — the informative payload lives
  in a hover-only Radix tooltip, so the cards legitimately show only the trigger.

## Capture harness traps

- **Enter animations are screenshotted at frame 0.** `package-capture.mjs` does not pass
  `animations: 'disabled'` to `page.screenshot()`, and the compiled `.animate-in` carries no
  `animation-fill-mode`, so anything using `data-[state=open]:slide-in-from-*-full` is
  captured at `translateY(-100%)` — the cell looks blank apart from a few pixels of edge.
  Hit by `Toast`/`Toaster`; `Sheet` and `Drawer` use the same pattern and are exposed.
  Per-preview remedy (portable, lives in the committed `.tsx`): `style={{ animation: "none" }}`
  on the animating element, plus `className="static"` on a `fixed` viewport like
  `ToastViewport`. Components that only shift `0.5rem` (Tooltip, HoverCard, Popover) look
  fine, so the bug is easy to miss.
  **The trap is timing-dependent, not universal.** `Sheet` *is* exposed — the bare
  `slide-in-from-right` class sets the same `--tw-enter-translate-x: 100%` as the `-full`
  variant — but its cards captured fine because the screenshot landed after the 500ms enter
  animation, at which point the element returns to its natural position (no fill-mode). So
  the blank window is the first ~500ms and is not reproducible on demand. `Drawer` is immune
  for a different reason: vaul animates with inline transforms and no `slide-in-*` class.
  A durable fix belongs at capture level (`animations: 'disabled'`, or forcing
  `animation-fill-mode: both`), not per-preview.
- **A capture can drop a row.** One `Toggle` capture silently omitted the second variant row;
  an identical recapture rendered it. If a cell looks incomplete, recapture before rewriting
  the preview.
- **Don't sweep `.design-sync/learnings/` while any wave is still active** — a wave that has
  already written its file loses it and has to rewrite from memory. Fold only the files of
  waves that have reported complete.
- **`preview-rebuild.mjs`'s `n/n` count is not trustworthy** when `.stories-map.json` is
  missing — it reported `✓ rebuilt 9/9` while only 4 files landed in `_preview/`. Verify
  `ds-bundle/_preview/<Name>.js` exists.
- **Never run `package-build.mjs` while preview waves are working.** It `rm -rf`s the whole
  bundle and only writes `.stories-map.json` at the very end, so every scoped
  `preview-rebuild`/`package-capture` fails with `[NO_MANIFEST]` for the build's full
  duration (~25 min under parallel load). Equally: **make every `cfg.overrides` edit before
  the build that precedes a wave** — adding an override afterwards stamps those components
  `[CONFIG_STALE]`, and only a full rebuild re-stamps.

## Preview composition gotchas (learned the hard way)

- **`Form`** is `FormProvider` from react-hook-form under another name — spread it
  (`<Form {...form}>`), never `form={form}`. Static validation errors come from
  `useForm({ errors: {...} })`, no submit round-trip needed.
- **`Calendar`** (react-day-picker 8.10.1) accepts a `today` prop — pass it alongside
  `defaultMonth` or the "today" accent lands on the real date and the screenshot changes
  every day.
- **`FloatingActionButton`** only composes inline at `position="center"`; every other value
  puts `fixed` on the wrapper and the button escapes the card. `icon` takes a component
  reference (`icon={Plus}`), not an element.
- **`Sidebar`** must be inside `SidebarProvider` (it supplies `--sidebar-width`), needs
  `collapsible="none"`, and the provider needs `className="min-h-0 h-96"` — twMerge drops
  its `min-h-svh`, which otherwise stretches the card to viewport height.
- **`NavigationMenu`** renders closed by default; `defaultValue` on the root plus a matching
  `value` on an item opens one panel, and the panel needs a tall wrapper or it clips.
- **`ScrollArea` / `ChartContainer`** need an explicit height (`h-64`); without it `h-full`
  resolves to 0 and the cell collapses. `ChartContainer` also needs a width, since its base
  class is `aspect-video`.
- **`ResizablePanelGroup` cannot be sized by a class at all.** react-resizable-panels writes
  `height: 100%` as an **inline style** on the PanelGroup, so an `h-64` class is silently
  overridden — twMerge never sees it and every cell collapses to content height (the vertical
  one to a hairline). Wrap it: `<div className="h-64"><ResizablePanelGroup …></div>`, group
  left unstyled.
- **`Carousel`'s `CarouselPrevious`/`CarouselNext` sit outside the carousel box**
  (`-left-12` / `-top-12`), so they are clipped by the cell edge. The wrapper needs `px-12`
  (horizontal) or `py-12` (vertical) gutters.
- **`Sidebar` at `h-96` overflows** with a header + two groups + footer (~15px), and the footer
  slices the last menu row. Trim a row, or raise the card viewport above `760x560` — `h-96` is
  the tallest standard Tailwind height, and a realistic app-shell sidebar wants ~440px.
- **`BulkActionBar`** returns `null` when `count <= 0`, so a zero-selection cell renders empty.
- **`ToggleGroup`** passes `variant`/`size` to items by context — set them on the group.
- **`Combobox`** requires `value` and `onChange`, and its width comes from a `width` prop
  taking a Tailwind class string, not `className`.
- **`ContextMenu` has no controlled `open`** — Radix's root takes only `dir`/`modal`/
  `onOpenChange`. Previews open it by dispatching a real `contextmenu` MouseEvent at the
  trigger in a mount effect, aimed at the trigger's **bottom-right corner**
  (`rect.right - 8`, `rect.bottom - 6`): the menu spawns at the cursor, so a centre-aimed
  event buries the row that gives the cell its context.
- **`Menubar` opens from the root**: `<Menubar defaultValue="x">` + `<MenubarMenu value="x">`.
  `MenubarMenu` has no `open`. `DropdownMenuSub` does take its own `open`, so a parent menu
  and its submenu can both be captured open in one cell.
- **`Drawer` needs `modal={false}`** inside a card — vaul's modal path locks scroll and fights
  the card container. Cost is the backdrop dim, a fair trade for a static card.
- **`BasicDropdown` is a styled native `<select>`**, not a popover: controlled (`value` +
  `onChange` required, no `defaultValue`), `width` is a Tailwind class string defaulting to
  the arbitrary `w-[300px]` (pass `width="w-full"` and size the wrapper), and its **open state
  is un-capturable** because the option list is drawn by the OS, not the DOM.
- **`DropdownPortal`** takes a real `isOpen` prop, but measures `triggerRef` in an effect to
  copy the trigger's width — so a preview must hold the trigger node in **`useState`, not
  `useRef`**, or the panel sizes itself from a null trigger and never corrects. `maxHeight` is
  a CSS length string, not a class.
- **`Command`'s `CommandInput` is uncontrolled by cmdk**, so `defaultValue` never paints into
  the field. Previews use `shouldFilter={false}` so authored results stay visible.
- **Bottom-anchored overlays crop at the card's bottom edge** at the `760x560` single-card
  viewport (`Drawer`, `Sheet side="bottom"`). That's faithful behaviour, but it means the last
  element may not be visible — put the payload above the footer.
- **`ResponsiveTable` / `MobileCardList` styling is hand-written CSS**, not Tailwind
  (`table-modern`, `card-list-item`, `col-hide-mobile` in `client/src/index.css`). It ships
  because the sync compiles `index.css` itself — it would vanish if `cssEntry` ever narrowed
  to Tailwind utility output only.

## App-code findings (real bugs, NOT worked around in previews)

These were found while composing previews against the real components. Previews render them
faithfully rather than masking them, so the cards stay honest.

- `slider.tsx` hardcodes a single `<SliderPrimitive.Thumb />`, so a two-value range slider
  renders the range fill but only ONE handle. Needs to map over `value ?? defaultValue`.
- `checkbox.tsx` has no indeterminate rendering — `checked="indeterminate"` paints a filled
  azure box with no glyph, indistinguishable from checked.
- `status-badge-with-help.tsx` never forwards `type` to the inner `StatusBadge`, so
  purchase-order statuses are coloured and labelled by `getRequisitionStatusConfig`:
  `on_hold` renders as the fallback `On_hold`, and `issued`/`delivered`/`draft` fall through
  to grey. **No purchase-order cell was authored for it** — a card showing this would teach
  the design agent the bug. Add one once `type` is forwarded.
- `loading-skeleton.tsx` applies `shimmer-effect` at lines 39 and 55; that class is defined
  nowhere. The real animation is `animate-shimmer` (keyframes at `tailwind.config.ts:131`
  and `:151`, used correctly by `animated-card.tsx`). The `animate` prop has therefore been
  a silent no-op since it was written — a one-word fix, in the app as well as the bundle.
- `performance-badge.tsx` declares `showIcon` in its props interface but never reads it.
- `floating-action-button.tsx` pairs `bg-muted` with `text-white` for `variant="secondary"`,
  giving a white icon on a pale grey circle — unreadable on light backgrounds.
- `circular-progress.tsx` hardcodes `#10B981` / `#F59E0B` / `#EF4444`, bypassing the token
  palette entirely, and its centre label reads "On Time" unconditionally.
- `combobox.tsx` owns `open` in internal `useState` with no `open`/`defaultOpen` prop, so its
  popover can never be shown in a static preview. Its card shows the closed trigger only.
- `help-tooltip.tsx` hardcodes its own `TooltipProvider` + `Tooltip` with no `open`
  passthrough (and nests a redundant provider inside the harness's). Adding `open?: boolean`
  to `HelpTooltipProps` would make the bubble previewable.
- `command.tsx` renders **every** `CommandItem` at 50% opacity. It styles items with
  `data-[disabled]:opacity-50`, but cmdk v1 emits the attribute unconditionally
  (`data-disabled":!!A` in `node_modules/cmdk/dist/index.mjs`), so a non-disabled item ships
  `data-disabled="false"` — and the attribute-*presence* selector matches `"false"` just as
  happily as `"true"`. Fix is `data-[disabled=true]:…`. This hits the app's own `Combobox`
  and the requisition form's supplier/item lookup, so `Combobox` is worth re-checking for the
  same washed-out look.
- `dropdown-portal.tsx` positions with `position: fixed` but adds `window.pageYOffset` /
  `pageXOffset` to the coordinates. Fixed positioning is already viewport-relative, so the
  panel drifts by the scroll offset on any scrolled page. Correct only at scroll 0 (which is
  where preview cards render, so it never showed up in a card).
- `label.tsx` carries `peer-disabled:` classes, which are general-sibling rules — they only
  fire when the Label follows its control. In the app's usual stacked layout (label above
  input) they never apply. `Label` is also an inline `<label>`, so it shares a line with a
  narrow control unless given `className="block"`.

## Deliberate preview limitations

- `Select` stays in grid card mode: `SelectContent` is portalled and escapes a grid card, so
  every Select cell shows a closed trigger. Making it `cardMode: "single"` would buy one open
  menu at the cost of the whole variant sweep — not worth it.
- `ThemeToggle` can only show its light-theme resting state; the card harness has no
  per-component "render under `.dark`" option.
- `ResponsiveTable`'s `hideOnMobile`/`hideOnTablet` collapse is viewport-driven and not
  observable in a still.
- `ChartContainer` has **no usages anywhere in `client/src/`** — its stories are authored
  from scratch (committed/invoiced spend, requisitions raised, budget drawdown).

## Known gaps in the shipped artifacts

- **Every `.d.ts` is a stub.** All 72 emit `export interface <Name>Props { [key: string]: unknown }`
  — the interface name is right, the prop contract is empty. This repo is an app with no built
  library `dist/`, so the converter has no real declaration tree to derive from and falls back to
  the permissive shape. Consequence: the design agent gets **no** prop types from `.d.ts`; every
  API fact it has comes from `<Name>.prompt.md`, the preview `.jsx`, and `conventions.md`. Those
  three are therefore load-bearing — keep the variant/prop enumerations in `conventions.md`
  accurate. The lever if this is ever worth fixing is `cfg.dtsPropsFor` (per-component prop
  shapes in the config); a real `tsc --emitDeclarationOnly` pass over `client/src/components/ui`
  would be the thorough version.
- **Checking whether a class shipped: use `includes`, not a naive regex.** Tailwind writes a
  LITERAL backslash into class selectors (`.md\:grid-cols-2`, `.space-y-1\.5`). A regex built by
  escaping only regex metacharacters reports every responsive and fractional utility as missing.
  `.ds-sync/check-resp.mjs` does it correctly (`n.replace(/([:.])/g, '\\$1')` + `includes`);
  `.ds-sync/check-conventions.mjs` has the naive-regex flaw and false-positives on
  `space-y-1.5` / `md:grid-cols-2` — trust the former. As of this sync the CSS ships 48
  `@media (min-width` blocks and every class named in `conventions.md` verifies.

## Re-sync risks

- **`compiled.css` is a build artifact** (gitignored). A sync that forgets the Tailwind
  step will build against a stale or missing stylesheet — `[CSS_PLACEHOLDER]` or a
  bundle full of unstyled cards.
- **`.design-sync/entry.ts` is a static list.** New files added to
  `client/src/components/ui/` do NOT appear automatically — re-run
  `node .ds-sync/gen-config.mjs`-equivalent (or add the export + `componentSrcMap` entry
  and a `.design-sync/docs/<Name>.md` category stub by hand).
- **Grouping comes from `.design-sync/docs/<Name>.md` frontmatter stubs**, not from the
  source tree (every component lives in one flat `ui/` dir, so the dir-derived group is
  always `general`). A new component with no stub lands in `general`.
- **Stale `.jsx`/`.js` duplicates** of `.tsx` sources are gitignored but can exist on disk;
  the barrel imports extension-less specifiers, so esbuild could pick a stale `.jsx`.
  Run `npm run clean:jsx` before a sync if the repo has been built recently.
- Playwright: the render check needs a browser matching the cached chromium build.
  This machine has chromium 1223 cached → **playwright 1.60.0** is the version to install
  into `.ds-sync/` (1.62 wants 1234 and would trigger a 200 MB download).
