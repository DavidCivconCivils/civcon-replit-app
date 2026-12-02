// Purchase type, Product/Service or Category, Class and VAT for one order line.
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { cn } from "@/lib/utils";
import type { QbOrderCoding } from "@/hooks/useQbOrderCoding";
import { codeFieldId, purchaseTypeOf, switchPurchaseType, type LineCoding, type PurchaseType, type SuggestedFields } from "@/lib/qbLineCoding";

interface Props {
  /** Unique per line; the checklist jumps to these fields */
  lineKey: string;
  lineNumber: number;
  value: LineCoding;
  qb: QbOrderCoding;
  disabled?: boolean;
  /** Fields filled in from a suggestion and not yet changed */
  suggested?: SuggestedFields;
  onChange: (patch: LineCoding) => void;
}

const NONE = "__none";
const TYPES: { value: PurchaseType; label: string }[] = [
  { value: "product", label: "Product/Service" },
  { value: "category", label: "Category" },
];

export default function QbLineCodingFields({ lineKey, lineNumber, value, qb, disabled, suggested, onChange }: Props) {
  const type = purchaseTypeOf(value);
  const product = type === "product";
  const codeLabel = product ? "Product/Service" : "Category";
  const code = product ? value.qbItemId : value.qbAccountId;

  const picker = (
    field: "code" | "class" | "vat",
    label: string,
    options: ComboboxOption[],
    selected: string | null | undefined,
    pick: (id: string | null) => void,
    highlight: boolean,
    isSuggested = false,
  ) => (
    <div id={codeFieldId(lineKey, field)} className="grid content-start gap-1 min-w-0 rounded-lg">
      <span className="text-xs font-medium text-muted-foreground">
        {label}
        {isSuggested && <span className="ml-1.5 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary" data-testid={`qb-suggested-${field}`}>Suggested</span>}
      </span>
      <Combobox
        options={selected ? [{ value: NONE, label: "None (clear)" }, ...options] : options}
        value={selected ?? ""}
        onChange={(v) => pick(v === NONE ? null : v)}
        placeholder={qb.loading ? "Loading…" : `Choose ${label}`}
        emptyText={`No matching ${label}`}
        width="w-[280px] max-w-[calc(100vw-3rem)]"
        className={cn("h-10 !w-full rounded-lg px-3 text-sm", highlight && "border-warning bg-warning/10")}
        disabled={disabled || qb.loading}
      />
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-3 border-t border-border pt-3 sm:grid-cols-2" data-testid={`qb-line-coding-${lineNumber}`}>
      <div className="grid content-start gap-1 min-w-0">
        <span className="text-xs font-medium text-muted-foreground">Purchase type</span>
        <div className="grid h-10 grid-cols-2 gap-0.5 rounded-lg bg-muted p-0.5" role="group" aria-label={`Line ${lineNumber} purchase type`}>
          {TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              aria-pressed={type === t.value}
              disabled={disabled}
              onClick={() => type !== t.value && onChange(switchPurchaseType(t.value))}
              className={cn("truncate rounded-md px-1 text-xs", type === t.value ? "bg-card font-semibold shadow-sm" : "text-muted-foreground")}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {picker("code", codeLabel, product ? qb.options.items : qb.options.accounts, code,
        (id) => onChange(product ? { qbType: type, qbItemId: id } : { qbType: type, qbAccountId: id }), !code && !qb.loading, !!suggested?.code && !!code)}
      {qb.options.classes.length > 0 && picker("class", "Class", qb.options.classes, value.qbClassId, (id) => onChange({ qbClassId: id }), false, !!suggested?.class && !!value.qbClassId)}
      {picker("vat", "VAT", qb.options.taxCodes, value.qbTaxCodeId, (id) => onChange({ qbTaxCodeId: id }), false, !!suggested?.vat && !!value.qbTaxCodeId)}
    </div>
  );
}
