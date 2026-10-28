import { useRef, useState } from "react";
import { X, Upload, FileSpreadsheet, Download, Loader2 } from "lucide-react";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import { useToast } from "@/hooks/use-toast";
import {
  TRAINING_IMPORT_MAX_ROWS,
  TRAINING_REPORT_HEADERS,
  parseCsv,
  rowsFromTable,
  toCsv,
  type TrainingImportAction,
  type TrainingImportRow,
  type TrainingImportSummary,
} from "@shared/trainingImport";

type ImportCertificationsModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

type ResultFilter = "all" | "changes" | "skip" | "error";

const ACTION_STYLES: Record<TrainingImportAction, { label: string; className: string }> = {
  create: { label: "New", className: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" },
  update: { label: "Update", className: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" },
  skip: { label: "Skip", className: "bg-muted text-muted-foreground" },
  error: { label: "Error", className: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400" },
};

function errorMessage(error: unknown): string {
  return formatApiError(error, "Something went wrong reading the file.");
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_COLUMNS = 50;

type Cell = string | number | null;

// Reads the first sheet cell by cell (bounded rows/columns). Numbers stay
// numeric for the shared parser (dates are serials), except a zero-padded
// number such as a card number, which keeps the text shown (e.g. 00123456).
async function readSpreadsheet(file: File): Promise<Cell[][]> {
  // Loaded on demand so the spreadsheet library isn't in the main bundle.
  // xlsx@0.18.5 has known prototype-pollution/ReDoS advisories, hence the
  // size/row limits and no formula/HTML parsing.
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(await file.arrayBuffer(), {
    type: "array",
    sheetRows: TRAINING_IMPORT_MAX_ROWS + 2,
    cellNF: true, // keep number formats so date cells can be told apart
    cellFormula: false,
    cellHTML: false,
    cellStyles: false,
  });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet || !sheet["!ref"]) throw new Error("The workbook has no sheets.");

  const range = XLSX.utils.decode_range(sheet["!ref"]);
  const lastRow = Math.min(range.e.r, range.s.r + TRAINING_IMPORT_MAX_ROWS + 1);
  const lastCol = Math.min(range.e.c, range.s.c + MAX_COLUMNS - 1);
  const table: Cell[][] = [];
  for (let r = range.s.r; r <= lastRow; r++) {
    const row: Cell[] = [];
    let hasValue = false;
    for (let c = range.s.c; c <= lastCol; c++) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })] as { t?: string; v?: unknown; w?: string; z?: string | number } | undefined;
      let value: Cell = "";
      if (cell && cell.v !== undefined && cell.v !== null) {
        if (cell.t === "n" && typeof cell.v === "number") {
          const isDate = cell.z !== undefined && XLSX.SSF.is_date(cell.z);
          const shown = cell.w?.trim() ?? "";
          value = !isDate && /^0\d+$/.test(shown) ? shown : cell.v;
        } else if (cell.v instanceof Date) {
          value = cell.w ?? cell.v.toISOString().slice(0, 10);
        } else {
          value = String(cell.v);
        }
      }
      if (value !== "") hasValue = true;
      row.push(value);
    }
    if (hasValue) table.push(row);
  }
  return table;
}

async function readRows(file: File): Promise<TrainingImportRow[]> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`The file is ${(file.size / 1024 / 1024).toFixed(1)} MB — the limit is 5 MB. Split it into smaller files.`);
  }
  const isCsv = /\.csv$/i.test(file.name) || file.type === "text/csv";
  const table: Cell[][] = isCsv ? parseCsv(await file.text()) : await readSpreadsheet(file);

  const { rows, missing } = rowsFromTable(table);
  if (missing.length > 0) {
    throw new Error(`Missing column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}. Download the template to see the expected layout.`);
  }
  if (rows.length === 0) throw new Error("No rows found under the header row.");
  if (rows.length > TRAINING_IMPORT_MAX_ROWS) {
    throw new Error(`The file has ${rows.length} rows — import at most ${TRAINING_IMPORT_MAX_ROWS} at a time.`);
  }
  return rows;
}

function downloadTemplate() {
  const csv = toCsv([
    [...TRAINING_REPORT_HEADERS],
    ["Joe Bloggs", "Operative", "CSCS", "Green CSCS Labourer Card", "", "12345678", "01/07/2024", "30/06/2029", "", "", ""],
    ["Joe Bloggs", "Operative", "NPORS", "N204AA - Forward Tipping Dumper", "", "N123456", "", "31/05/2028", "", "", ""],
  ]);
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "training-matrix-import-template.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function ImportCertificationsModal({ isOpen, onClose }: ImportCertificationsModalProps) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<TrainingImportRow[]>([]);
  const [createMissingEmployees, setCreateMissingEmployees] = useState(true);
  const [preview, setPreview] = useState<TrainingImportSummary | null>(null);
  const [filter, setFilter] = useState<ResultFilter>("all");
  const [error, setError] = useState("");
  const [isWorking, setIsWorking] = useState(false);
  // Only the latest preview request may update the screen: toggling the
  // option or picking another file makes earlier responses stale.
  const requestIdRef = useRef(0);

  const reset = () => {
    requestIdRef.current += 1;
    setFileName("");
    setRows([]);
    setPreview(null);
    setFilter("all");
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleClose = () => {
    if (isWorking) return;
    reset();
    onClose();
  };

  const runImport = async (importRows: TrainingImportRow[], dryRun: boolean, createMissing: boolean) => {
    const res = await apiRequest("POST", "/api/training/import", {
      rows: importRows,
      dryRun,
      createMissingEmployees: createMissing,
    });
    return (await res.json()) as TrainingImportSummary;
  };

  const loadPreview = async (importRows: TrainingImportRow[], createMissing: boolean) => {
    const requestId = ++requestIdRef.current;
    setIsWorking(true);
    setError("");
    setPreview(null);
    try {
      const summary = await runImport(importRows, true, createMissing);
      if (requestId === requestIdRef.current) setPreview(summary);
    } catch (e) {
      if (requestId === requestIdRef.current) setError(errorMessage(e));
    } finally {
      if (requestId === requestIdRef.current) setIsWorking(false);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    reset();
    const requestId = requestIdRef.current;
    setFileName(file.name);
    try {
      const parsed = await readRows(file);
      if (requestId !== requestIdRef.current) return;
      setRows(parsed);
      await loadPreview(parsed, createMissingEmployees);
    } catch (e) {
      if (requestId === requestIdRef.current) setError(errorMessage(e));
    }
  };

  const handleToggleCreateMissing = async (checked: boolean) => {
    setCreateMissingEmployees(checked);
    if (rows.length > 0) await loadPreview(rows, checked);
  };

  const handleConfirm = async () => {
    setIsWorking(true);
    setError("");
    try {
      const result = await runImport(rows, false, createMissingEmployees);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/training/certifications"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/training/certification-types"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/training/employees"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/training/job-roles"] }),
      ]);
      toast({
        title: "Import complete",
        description: `${result.created} card${result.created === 1 ? "" : "s"} added, ${result.updated} updated, ${result.skipped + result.errors} skipped.`,
      });
      setIsWorking(false);
      handleClose();
    } catch (e) {
      setError(errorMessage(e));
      setIsWorking(false);
    }
  };

  const dialogRef = useDialogA11y(isOpen, handleClose);

  if (!isOpen) return null;

  const changes = preview ? preview.created + preview.updated : 0;
  const visibleRows = (preview?.rows ?? []).filter((row) => {
    if (filter === "changes") return row.action === "create" || row.action === "update";
    if (filter === "skip" || filter === "error") return row.action === filter;
    return true;
  });

  return (
    <>
      <div className="fixed inset-0 bg-black/60 z-40" onClick={handleClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div
          className="bg-white dark:bg-muted rounded-2xl shadow-lg max-w-5xl w-full max-h-[90vh] flex flex-col"
          onClick={(e) => e.stopPropagation()}
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-certifications-title"
        >
          <div className="border-b border-border px-6 py-5 md:px-8 md:py-6 flex items-start justify-between gap-4">
            <div>
              <h2 id="import-certifications-title" className="text-2xl font-bold text-foreground dark:text-white">Import Cards &amp; Tickets</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Upload a CSV or Excel file with one card per row: employee name, scheme, category, card / ID number and expiry date.
              </p>
            </div>
            <button onClick={handleClose} aria-label="Close" className="p-2 hover:bg-muted rounded-lg" data-testid="button-close-import">
              <X className="w-6 h-6 text-muted-foreground" />
            </button>
          </div>

          <div className="px-6 py-5 md:px-8 overflow-y-auto flex-1 space-y-5">
            <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls,text/csv"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0])}
                data-testid="input-import-file"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isWorking}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
                data-testid="button-choose-import-file"
              >
                <Upload className="w-4 h-4" />
                {fileName ? "Choose another file" : "Choose file"}
              </button>
              <button
                type="button"
                onClick={downloadTemplate}
                className="px-4 py-2.5 border-2 border-border text-foreground hover:bg-muted rounded-lg font-medium flex items-center justify-center gap-2"
                data-testid="button-download-template"
              >
                <Download className="w-4 h-4" />
                Download template
              </button>
              {fileName && (
                <span className="text-sm text-muted-foreground flex items-center gap-2 min-w-0">
                  <FileSpreadsheet className="w-4 h-4 flex-shrink-0" />
                  <span className="truncate">{fileName} — {rows.length} row{rows.length === 1 ? "" : "s"}</span>
                </span>
              )}
            </div>

            <label className="flex items-start gap-3 text-sm text-foreground">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4"
                checked={createMissingEmployees}
                disabled={isWorking}
                onChange={(e) => handleToggleCreateMissing(e.target.checked)}
                data-testid="checkbox-create-missing-employees"
              />
              <span>
                Add operatives who aren't in the training matrix yet
                <span className="block text-muted-foreground">
                  New people get the job role from the file, or "Operative" if it's blank. Names are matched exactly (first + last).
                </span>
              </span>
            </label>

            <p className="text-xs text-muted-foreground">
              Dates are read day-first (31/05/2028). A month and year on its own (05/2028) is read as the last day of that month.
              If someone already has the same card, the one with the later expiry is kept.
            </p>

            {error && (
              <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-sm text-red-800 dark:text-red-300" data-testid="text-import-error">
                {error}
              </div>
            )}

            {isWorking && !preview && (
              <div className="flex items-center gap-2 text-muted-foreground text-sm">
                <Loader2 className="w-4 h-4 animate-spin" /> Checking file against the training matrix…
              </div>
            )}

            {preview && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <SummaryTile label="New cards" value={preview.created} active={filter === "changes"} onClick={() => setFilter("changes")} />
                  <SummaryTile label="Updates" value={preview.updated} active={filter === "changes"} onClick={() => setFilter("changes")} />
                  <SummaryTile label="Skipped" value={preview.skipped} active={filter === "skip"} onClick={() => setFilter("skip")} />
                  <SummaryTile label="Errors" value={preview.errors} active={filter === "error"} onClick={() => setFilter("error")} tone={preview.errors > 0 ? "danger" : undefined} />
                </div>

                {(preview.newEmployees.length > 0 || preview.newCertificationTypes.length > 0) && (
                  <div className="text-sm space-y-1 p-3 rounded-xl border border-border bg-muted/40">
                    {preview.newEmployees.length > 0 && (
                      <p><span className="font-semibold">New employees ({preview.newEmployees.length}):</span> {preview.newEmployees.join(", ")}</p>
                    )}
                    {preview.newCertificationTypes.length > 0 && (
                      <p><span className="font-semibold">New certification types ({preview.newCertificationTypes.length}):</span> {preview.newCertificationTypes.join(", ")}</p>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-2 text-sm">
                  <span className="text-muted-foreground">Showing:</span>
                  {(["all", "changes", "skip", "error"] as ResultFilter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFilter(f)}
                      className={`px-3 py-1 rounded-full border ${filter === f ? "border-blue-600 text-blue-600 dark:text-blue-400" : "border-border text-muted-foreground"}`}
                    >
                      {{ all: "All", changes: "Changes", skip: "Skipped", error: "Errors" }[f]}
                    </button>
                  ))}
                </div>

                <div className="border border-border rounded-xl overflow-x-auto max-h-[45vh] overflow-y-auto">
                  <table className="w-full min-w-[760px] text-sm">
                    <thead className="bg-muted sticky top-0">
                      <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                        <th className="px-3 py-2">Row</th>
                        <th className="px-3 py-2">Employee</th>
                        <th className="px-3 py-2">Card / Ticket</th>
                        <th className="px-3 py-2">Card / ID No.</th>
                        <th className="px-3 py-2">Expiry</th>
                        <th className="px-3 py-2">Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleRows.map((row) => (
                        <tr key={row.rowNumber} className="border-t border-border align-top" data-testid={`import-row-${row.rowNumber}`}>
                          <td className="px-3 py-2 text-muted-foreground">{row.rowNumber}</td>
                          <td className="px-3 py-2 font-medium text-foreground">{row.employeeName || "—"}</td>
                          <td className="px-3 py-2 text-foreground">{row.certificationName || "—"}</td>
                          <td className="px-3 py-2 font-mono text-foreground">{row.cardNumber || "—"}</td>
                          <td className="px-3 py-2 text-foreground whitespace-nowrap">{row.expiryDate || "—"}</td>
                          <td className="px-3 py-2">
                            <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold mr-2 ${ACTION_STYLES[row.action].className}`}>
                              {ACTION_STYLES[row.action].label}
                            </span>
                            <span className="text-muted-foreground">{row.message}</span>
                          </td>
                        </tr>
                      ))}
                      {visibleRows.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">Nothing to show for this filter.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-border px-6 py-4 md:px-8 flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
            <button
              type="button"
              onClick={handleClose}
              disabled={isWorking}
              className="px-6 py-2.5 border-2 border-border text-foreground hover:bg-muted rounded-xl font-semibold disabled:opacity-50"
              data-testid="button-cancel-import"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={isWorking || changes === 0}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              data-testid="button-confirm-import"
            >
              {isWorking && preview && <Loader2 className="w-4 h-4 animate-spin" />}
              {changes > 0 ? `Import ${changes} card${changes === 1 ? "" : "s"}` : "Nothing to import"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function SummaryTile({ label, value, active, onClick, tone }: {
  label: string;
  value: number;
  active: boolean;
  onClick: () => void;
  tone?: "danger";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left rounded-xl border-2 p-3 ${active ? "border-blue-600" : "border-border"} ${tone === "danger" ? "bg-red-50 dark:bg-red-900/20" : "bg-white dark:bg-muted"}`}
    >
      <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={`text-3xl font-black ${tone === "danger" ? "text-red-700 dark:text-red-300" : "text-foreground"}`}>{value}</p>
    </button>
  );
}
