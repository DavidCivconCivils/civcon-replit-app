// Financial Controller: choose the QuickBooks expense account, Class and VAT code for each
// line, so the PO can be sent to QuickBooks complete. Prefilled from what this supplier
// has been coded to before. Renders nothing when QuickBooks isn't connected.
// Wide screens show a ledger (one row per line); narrow screens show one card per line.
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { qbApi } from "@/lib/quickbooksApi";
import { applySuggestion, withoutSuggestedMarks, type LineSuggestionResult, type SuggestedFields } from "@/lib/qbLineCoding";
import { formatCurrency } from "@/lib/utils";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import type { RequisitionItem } from "@shared/schema";
import { activeOnly, lineProblems } from "@shared/qbReadiness";
import { useQbActiveLists } from "@/hooks/useQbActiveLists";

export interface ItemCoding {
  itemId: number;
  qbItemId: string | null;
  qbAccountId: string | null;
  qbClassId: string | null;
  qbTaxCodeId: string | null;
}

interface QbOption { id: string; name: string }
type LineSuggestion = LineSuggestionResult & { key: string };

interface Props {
  requisitionId: number;
  supplierId: number | null;
  projectId: number | null;
  disabled?: boolean;
  onChange: (coding: ItemCoding[]) => void;
}

const toOptions = (list: QbOption[] | undefined): ComboboxOption[] =>
  (list ?? []).map((o) => ({ value: o.id, label: o.name }));

// Compact trigger so the pickers fit a table cell.
const CELL = "h-9 w-full rounded-lg px-3 text-sm";

export default function ItemCodingTable({ requisitionId, supplierId, projectId, disabled, onChange }: Props) {
  const isWide = useMediaQuery("(min-width: 1024px)");
  const { data: status } = useQuery<{ connected: boolean }>({ queryKey: ["/api/quickbooks/status"] });
  const connected = status?.connected === true;

  const { data: items } = useQuery<RequisitionItem[]>({
    queryKey: [`/api/requisitions/${requisitionId}/items`],
    enabled: connected,
  });
  const accounts = useQuery<QbOption[]>({ queryKey: ["/api/quickbooks/accounts"], enabled: connected });
  const qbItems = useQuery<QbOption[]>({ queryKey: ["/api/quickbooks/items"], enabled: connected });
  const classes = useQuery<QbOption[]>({ queryKey: ["/api/quickbooks/classes"], enabled: connected });
  const taxCodes = useQuery<QbOption[]>({ queryKey: ["/api/quickbooks/tax-codes"], enabled: connected });
  // Per line: what the same wording was coded to before, and the project's Class
  const suggestion = useQuery<LineSuggestion[]>({
    queryKey: ["/api/quickbooks/suggestions/lines", requisitionId, supplierId, projectId, items?.map((i) => `${i.id}:${i.description}`).join("|")],
    queryFn: () => qbApi("POST", "/api/quickbooks/suggestions/lines", {
      supplierId,
      projectId,
      lines: (items ?? []).map((i) => ({ key: String(i.id), description: i.description })),
    }),
    enabled: connected && !!items?.length,
  });

  const { lists, settled: listsSettled } = useQbActiveLists(connected);

  const [coding, setCoding] = useState<Record<number, Omit<ItemCoding, "itemId">>>({});
  const [suggested, setSuggested] = useState<Record<number, SuggestedFields>>({});
  const seeded = useRef(false);

  // Seed once, when the lines and the suggestion are both known (or the suggestion can't come):
  // anything already saved on a line wins over the suggestion.
  const suggestionSettled = !items?.length || suggestion.isSuccess || suggestion.isError;
  useEffect(() => {
    if (seeded.current || !items || !suggestionSettled || !listsSettled) return;
    seeded.current = true;
    const byKey = new Map((suggestion.data ?? []).map((s) => [s.key, s]));
    const marks: Record<number, SuggestedFields> = {};
    setCoding(Object.fromEntries(items.map((i) => {
      // A saved code that is no longer active would show as a blank picker, so treat it as blank
      const saved = activeOnly({ qbItemId: i.qbItemId ?? null, qbAccountId: i.qbAccountId ?? null, qbClassId: i.qbClassId ?? null, qbTaxCodeId: i.qbTaxCodeId ?? null }, lists);
      const s = byKey.get(String(i.id));
      // Only blank fields are filled; a line already coded to a Category isn't switched to a Product/Service
      const { patch, fields } = s ? applySuggestion(saved, s) : { patch: {}, fields: {} };
      if (Object.keys(fields).length) marks[i.id] = fields;
      const { qbType: _type, ...coded } = patch;
      return [i.id, { ...saved, ...coded }];
    })));
    setSuggested(marks);
  }, [items, suggestionSettled, suggestion.data, listsSettled, lists]);

  useEffect(() => {
    onChange(connected ? Object.entries(coding).map(([id, c]) => ({ itemId: Number(id), ...c })) : []);
    // onChange is a fresh closure each render of the parent; only the coding matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coding, connected]);

  const itemOptions = useMemo(() => toOptions(qbItems.data), [qbItems.data]);
  const accountOptions = useMemo(() => toOptions(accounts.data), [accounts.data]);
  const classOptions = useMemo(() => toOptions(classes.data), [classes.data]);
  const taxOptions = useMemo(() => toOptions(taxCodes.data), [taxCodes.data]);

  if (!connected || !items?.length) return null;

  if (accounts.isError) {
    return (
      <p className="text-xs text-muted-foreground">
        Couldn't load QuickBooks codes. Close this and try again in a moment.
      </p>
    );
  }

  // Show a loading state until the lists and the suggestion have all arrived and been applied,
  // so Account/Class/VAT don't pop in one by one.
  const loadingCoding = accounts.isLoading || qbItems.isLoading || classes.isLoading || taxCodes.isLoading
    || !suggestionSettled || Object.keys(coding).length === 0;
  if (loadingCoding) {
    return (
      <div className="grid gap-3" data-testid="qb-item-coding-loading" aria-busy="true">
        <div>
          <p className="text-sm font-semibold">QuickBooks coding</p>
          <p className="text-xs text-muted-foreground">Loading accounts, classes and VAT codes from QuickBooks…</p>
        </div>
        {items.map((item) => (
          <div key={item.id} className="rounded-lg border border-border p-3 grid gap-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </div>
    );
  }

  const set = (itemId: number, patch: Partial<Omit<ItemCoding, "itemId">>) => {
    setSuggested((prev) => (prev[itemId] ? { ...prev, [itemId]: withoutSuggestedMarks(prev[itemId], patch)! } : prev));
    setCoding((prev) => ({ ...prev, [itemId]: { ...prev[itemId], ...patch } as Omit<ItemCoding, "itemId"> }));
  };

  const applyFirstToAll = () => {
    const first = coding[items[0].id];
    if (!first) return;
    setCoding(Object.fromEntries(items.map((i) => [i.id, { ...first }])));
    setSuggested({});
  };

  const tag = (id: number, field: keyof SuggestedFields) => suggested[id]?.[field] && (
    <p className="text-[11px] font-semibold text-primary" data-testid={`qb-suggested-${field}-${id}`}>Suggested</p>
  );

  const showClass = classOptions.length > 0; // a company that doesn't track Classes has none
  const problemsOf = (id: number) => lineProblems(coding[id] ?? {}, lists);
  const missing = items.filter((i) => problemsOf(i.id).length > 0).length;
  const grandTotal = items.reduce((sum, i) => sum + Number(i.totalPrice ?? 0), 0);

  const itemPicker = (id: number) => (
    <div className="grid gap-1.5 min-w-0">
      <Combobox
        options={itemOptions}
        value={coding[id]?.qbItemId ?? ""}
        onChange={(v) => set(id, { qbItemId: v || null })}
        placeholder="Product/Service"
        emptyText="No matching Product/Service"
        width="w-[320px]"
        className={CELL}
        disabled={disabled}
      />
      {coding[id]?.qbItemId ? (
        <p className="text-[11px] text-muted-foreground">Posts to this Product/Service's own account.</p>
      ) : (
        <Combobox
          options={accountOptions}
          value={coding[id]?.qbAccountId ?? ""}
          onChange={(v) => set(id, { qbAccountId: v || null })}
          placeholder={accounts.isLoading ? "Loading accounts..." : "Expense account (if no Product/Service)"}
          emptyText="No matching account"
          width="w-[320px]"
          className={CELL}
          disabled={disabled || accounts.isLoading}
        />
      )}
      {tag(id, "code")}
    </div>
  );
  const classPicker = (id: number) => (
    <div className="grid gap-1 min-w-0">
    <Combobox
      options={classOptions}
      value={coding[id]?.qbClassId ?? ""}
      onChange={(v) => set(id, { qbClassId: v || null })}
      placeholder="Class"
      emptyText="No matching class"
      width="w-[260px]"
      className={CELL}
      disabled={disabled}
    />
    {tag(id, "class")}
    </div>
  );
  const vatPicker = (id: number) => (
    <div className="grid gap-1 min-w-0">
    <Combobox
      options={taxOptions}
      value={coding[id]?.qbTaxCodeId ?? ""}
      onChange={(v) => set(id, { qbTaxCodeId: v || null })}
      placeholder={taxCodes.isLoading ? "Loading..." : "VAT"}
      emptyText="No matching VAT code"
      width="w-[220px]"
      className={CELL}
      disabled={disabled || taxCodes.isLoading}
    />
    {tag(id, "vat")}
    </div>
  );
  const quantityText = (item: RequisitionItem) => `${Number(item.quantity)} ${item.unit} @ ${formatCurrency(Number(item.unitPrice))}`;
  const lineWarning = (id: number) => problemsOf(id).length > 0 && (
    <p className="mt-1 text-[11px] font-medium text-warning">This line {problemsOf(id).join(", ")}</p>
  );

  return (
    <div className="grid gap-3 min-w-0" data-testid="qb-item-coding">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">QuickBooks coding</p>
          <p className="text-xs text-muted-foreground">
            Choose the Product/Service{showClass ? ", Class" : ""} and VAT for each line (or an expense account if there is no suitable Product/Service). Suggested from this supplier's earlier orders.
          </p>
        </div>
        {items.length > 1 && (
          <Button type="button" variant="outline" size="sm" onClick={applyFirstToAll} disabled={disabled}>
            Copy line 1 to all
          </Button>
        )}
      </div>

      {isWide ? (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[860px] border-collapse text-sm">
            <thead>
              <tr className="bg-muted/60 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <th className="w-10 px-3 py-2">#</th>
                <th className="px-3 py-2">Line</th>
                <th className="px-3 py-2 text-right">Amount</th>
                <th className="w-[26%] px-3 py-2">Product/Service</th>
                {showClass && <th className="w-[16%] px-3 py-2">Class</th>}
                <th className="w-[12%] px-3 py-2">VAT</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => (
                <tr key={item.id} className="border-t border-border align-top" data-testid={`qb-coding-row-${item.id}`}>
                  <td className="px-3 py-3 text-muted-foreground">{index + 1}</td>
                  <td className="px-3 py-3 min-w-0">
                    <p className="font-medium break-words">{item.description}</p>
                    <p className="text-xs text-muted-foreground">{quantityText(item)}</p>
                    {lineWarning(item.id)}
                  </td>
                  <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatCurrency(Number(item.totalPrice))}</td>
                  <td className="px-3 py-2">{itemPicker(item.id)}</td>
                  {showClass && <td className="px-3 py-2">{classPicker(item.id)}</td>}
                  <td className="px-3 py-2">{vatPicker(item.id)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-border bg-muted/40">
                <td colSpan={2} className="px-3 py-2 text-right text-muted-foreground">Total</td>
                <td className="px-3 py-2 text-right font-bold tabular-nums">{formatCurrency(grandTotal)}</td>
                <td colSpan={showClass ? 3 : 2} />
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        items.map((item, index) => (
          <div key={item.id} className="grid gap-2 rounded-lg border border-border p-3" data-testid={`qb-coding-row-${item.id}`}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="min-w-0 break-words text-sm font-medium">{index + 1}. {item.description}</p>
              <span className="shrink-0 text-sm font-semibold tabular-nums">{formatCurrency(Number(item.totalPrice))}</span>
            </div>
            <p className="text-xs text-muted-foreground">{quantityText(item)}</p>
            {lineWarning(item.id)}
            {itemPicker(item.id)}
            <div className={showClass ? "grid grid-cols-2 gap-2" : "grid"}>
              {showClass && classPicker(item.id)}
              {vatPicker(item.id)}
            </div>
          </div>
        ))
      )}

      {missing > 0 && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          {missing} line{missing === 1 ? " is" : "s are"} not fully coded yet. The order can't go ahead until every line has a Product/Service (or account){showClass ? ", a Class" : ""} and VAT.
        </p>
      )}
    </div>
  );
}
