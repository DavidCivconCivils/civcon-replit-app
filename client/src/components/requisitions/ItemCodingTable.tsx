// Financial Controller: choose the QuickBooks expense account, Class and VAT code for each
// line, so the PO can be sent to QuickBooks complete. Prefilled from what this supplier
// has been coded to before. Renders nothing when QuickBooks isn't connected.
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import type { RequisitionItem } from "@shared/schema";

export interface ItemCoding {
  itemId: number;
  qbItemId: string | null;
  qbAccountId: string | null;
  qbClassId: string | null;
  qbTaxCodeId: string | null;
}

interface QbOption { id: string; name: string }
interface Suggestion { itemId?: string | null; accountId: string | null; classId: string | null; taxCodeId: string | null }

interface Props {
  requisitionId: number;
  supplierId: number | null;
  disabled?: boolean;
  onChange: (coding: ItemCoding[]) => void;
}

const toOptions = (list: QbOption[] | undefined): ComboboxOption[] =>
  (list ?? []).map((o) => ({ value: o.id, label: o.name }));

export default function ItemCodingTable({ requisitionId, supplierId, disabled, onChange }: Props) {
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
  const suggestion = useQuery<Suggestion>({
    queryKey: [`/api/quickbooks/suggestions?supplierId=${supplierId}`],
    enabled: connected && !!supplierId,
  });

  const [coding, setCoding] = useState<Record<number, Omit<ItemCoding, "itemId">>>({});
  const seeded = useRef(false);

  // Seed once, when the lines and the suggestion are both known (or the suggestion can't come):
  // anything already saved on a line wins over the suggestion.
  const suggestionSettled = !supplierId || suggestion.isSuccess || suggestion.isError;
  useEffect(() => {
    if (seeded.current || !items || !suggestionSettled) return;
    seeded.current = true;
    const s = suggestion.data;
    setCoding(Object.fromEntries(items.map((i) => [i.id, {
      qbItemId: i.qbItemId ?? s?.itemId ?? null,
      qbAccountId: i.qbAccountId ?? s?.accountId ?? null,
      qbClassId: i.qbClassId ?? s?.classId ?? null,
      qbTaxCodeId: i.qbTaxCodeId ?? s?.taxCodeId ?? null,
    }])));
  }, [items, suggestionSettled, suggestion.data]);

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
        Couldn't load QuickBooks codes. You can still approve; Finance will code this order in QuickBooks.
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
          <Label>QuickBooks coding</Label>
          <p className="text-xs text-muted-foreground">Loading accounts, classes and VAT codes from QuickBooks…</p>
        </div>
        {items.map((item) => (
          <div key={item.id} className="rounded-md border border-border p-3 grid gap-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-9 w-full" />
            <div className="grid grid-cols-2 gap-2">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  const set = (itemId: number, patch: Partial<Omit<ItemCoding, "itemId">>) =>
    setCoding((prev) => ({ ...prev, [itemId]: { ...prev[itemId], ...patch } as Omit<ItemCoding, "itemId"> }));

  const applyFirstToAll = () => {
    const first = coding[items[0].id];
    if (!first) return;
    setCoding(Object.fromEntries(items.map((i) => [i.id, { ...first }])));
  };

  const showClass = classOptions.length > 0; // a company that doesn't track Classes has none
  const missing = items.filter((i) => !coding[i.id]?.qbAccountId && !coding[i.id]?.qbItemId).length;

  return (
    <div className="grid gap-3" data-testid="qb-item-coding">
      <div className="flex items-start justify-between gap-2">
        <div>
          <Label>QuickBooks coding</Label>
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

      {items.map((item, index) => (
        <div key={item.id} className="rounded-md border border-border p-3 grid gap-2">
          <p className="text-sm font-medium">
            {index + 1}. {item.description}
            <span className="font-normal text-muted-foreground"> ({Number(item.quantity)} {item.unit} @ £{Number(item.unitPrice).toFixed(2)})</span>
          </p>
          <Combobox
            options={itemOptions}
            value={coding[item.id]?.qbItemId ?? ""}
            onChange={(v) => set(item.id, { qbItemId: v || null })}
            placeholder="Product/Service"
            emptyText="No matching Product/Service"
            width="w-[280px]"
            className="w-full"
            disabled={disabled}
          />
          {coding[item.id]?.qbItemId ? (
            <p className="text-xs text-muted-foreground">Posts to this Product/Service's own account.</p>
          ) : (
            <Combobox
              options={accountOptions}
              value={coding[item.id]?.qbAccountId ?? ""}
              onChange={(v) => set(item.id, { qbAccountId: v || null })}
              placeholder={accounts.isLoading ? "Loading accounts..." : "Expense account (if no Product/Service)"}
              emptyText="No matching account"
              width="w-[280px]"
              className="w-full"
              disabled={disabled || accounts.isLoading}
            />
          )}
          <div className={showClass ? "grid grid-cols-2 gap-2" : "grid"}>
            {showClass && (
              <Combobox
                options={classOptions}
                value={coding[item.id]?.qbClassId ?? ""}
                onChange={(v) => set(item.id, { qbClassId: v || null })}
                placeholder="Class"
                emptyText="No matching class"
                width="w-[240px]"
                className="w-full"
                disabled={disabled}
              />
            )}
            <Combobox
              options={taxOptions}
              value={coding[item.id]?.qbTaxCodeId ?? ""}
              onChange={(v) => set(item.id, { qbTaxCodeId: v || null })}
              placeholder={taxCodes.isLoading ? "Loading..." : "VAT"}
              emptyText="No matching VAT code"
              width="w-[240px]"
              className="w-full"
              disabled={disabled || taxCodes.isLoading}
            />
          </div>
        </div>
      ))}

      {missing > 0 && (
        <p className="text-xs text-amber-700">
          {missing} line{missing === 1 ? " has" : "s have"} no Product/Service or account yet. The PO can't be sent to QuickBooks until every line has one.
        </p>
      )}
    </div>
  );
}
