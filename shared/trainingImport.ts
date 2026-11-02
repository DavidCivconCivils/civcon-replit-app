// Shared helpers for the Training Matrix CSV/Excel import and the detailed
// report export. Pure functions only so the client (parsing/preview) and the
// server (validation/planning) apply exactly the same rules.

export const TRAINING_REPORT_HEADERS = [
  "Employee Name",
  "Job Role",
  "Scheme",
  "Category",
  "Variant",
  "Card / ID Number",
  "Issue Date",
  "Expiry Date",
  "Status",
  "Days Until Expiry",
  "Notes",
] as const;

export const TRAINING_IMPORT_MAX_ROWS = 5000;

export type TrainingImportField =
  | "employeeName"
  | "firstName"
  | "lastName"
  | "jobRole"
  | "scheme"
  | "category"
  | "variant"
  | "cardNumber"
  | "issueDate"
  | "expiryDate"
  | "notes";

/** One card/ticket row as sent from the client to the import endpoint. */
export type TrainingImportRow = {
  rowNumber: number;
  employeeName: string;
  jobRole: string;
  scheme: string;
  category: string;
  variant: string;
  cardNumber: string;
  issueDate: string;
  expiryDate: string;
  notes: string;
};

export type TrainingImportAction = "create" | "update" | "skip" | "error";

export type TrainingImportRowResult = {
  rowNumber: number;
  employeeName: string;
  certificationName: string;
  cardNumber: string | null;
  expiryDate: string | null;
  action: TrainingImportAction;
  message: string;
  newEmployee: boolean;
  newCertificationType: boolean;
};

export type TrainingImportSummary = {
  dryRun: boolean;
  total: number;
  created: number;
  updated: number;
  skipped: number;
  errors: number;
  newEmployees: string[];
  newCertificationTypes: string[];
  rows: TrainingImportRowResult[];
};

// Header aliases, compared after lower-casing and stripping everything that is
// not a letter or digit ("Card / ID Number" -> "cardidnumber").
const HEADER_ALIASES: Record<TrainingImportField, string[]> = {
  employeeName: ["employeename", "name", "fullname", "operative", "operativename", "employee", "worker", "workername"],
  firstName: ["firstname", "forename", "givenname"],
  lastName: ["lastname", "surname", "familyname"],
  jobRole: ["jobrole", "role", "trade", "jobtitle", "position"],
  scheme: ["scheme", "cardscheme", "cardtype", "awardingbody", "provider", "issuer"],
  category: ["category", "certification", "certificationname", "ticket", "tickettype", "qualification", "card", "cardname", "course", "training"],
  variant: ["variant"],
  cardNumber: [
    "cardidnumber", "cardnumber", "idnumber", "cardid", "cardno", "certificatenumber", "certificateno",
    "certnumber", "certno", "registrationnumber", "regnumber", "ticketnumber", "licencenumber",
    "licensenumber", "operatorid", "operatornumber",
  ],
  issueDate: ["issuedate", "issued", "dateofissue", "validfrom", "datepassed", "passdate"],
  expiryDate: ["expirydate", "expiry", "expires", "expirationdate", "dateofexpiry", "validuntil", "validto", "renewaldate"],
  notes: ["notes", "note", "comments", "comment"],
};

export function normalizeHeader(header: string): string {
  return String(header ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

export type HeaderMapping = Partial<Record<TrainingImportField, number>>;

export function mapHeaders(headers: string[]): { mapping: HeaderMapping; missing: string[] } {
  const normalized = headers.map(normalizeHeader);
  const mapping: HeaderMapping = {};
  (Object.keys(HEADER_ALIASES) as TrainingImportField[]).forEach((field) => {
    // Aliases are listed in priority order, so the first alias found wins.
    for (const alias of HEADER_ALIASES[field]) {
      const index = normalized.indexOf(alias);
      if (index !== -1 && !Object.values(mapping).includes(index)) {
        mapping[field] = index;
        return;
      }
    }
  });

  const missing: string[] = [];
  if (mapping.employeeName === undefined && (mapping.firstName === undefined || mapping.lastName === undefined)) {
    missing.push("Employee Name");
  }
  if (mapping.category === undefined) missing.push("Category");
  if (mapping.expiryDate === undefined) missing.push("Expiry Date");
  return { mapping, missing };
}

/** Minimal RFC 4180 CSV parser (quoted fields, escaped quotes, CRLF, BOM). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && input[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function toIso(year: number, month: number, day: number): string | null {
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1) return null;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > daysInMonth) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

function endOfMonth(year: number, month: number): string | null {
  if (month < 1 || month > 12) return null;
  return toIso(year, month, new Date(Date.UTC(year, month, 0)).getUTCDate());
}

function fullYear(year: number): number {
  return year < 100 ? 2000 + year : year;
}

/** Excel stores dates as days since 1899-12-30 (accounting for the 1900 leap-year bug). */
export function excelSerialToIso(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 1 || serial > 120000) return null;
  const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
  return toIso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/**
 * Converts the date formats found on cards and in spreadsheets to YYYY-MM-DD.
 * Numeric dates are read day-first (UK). A month/year on its own (e.g. a card
 * showing "Expires 06/2028") is treated as the last day of that month.
 */
export function normalizeDate(raw: string | number | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  // A bare year (e.g. 2028) is not a full date, and as an Excel serial it would be 1905.
  if (typeof raw === "number") return isBareYear(raw) ? null : excelSerialToIso(raw);
  const value = String(raw).trim();
  if (!value) return null;

  let m = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (m) return toIso(Number(m[1]), Number(m[2]), Number(m[3]));

  m = value.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/);
  if (m) return toIso(fullYear(Number(m[3])), Number(m[2]), Number(m[1]));

  m = value.match(/^(\d{1,2})[/.\-](\d{4}|\d{2})$/);
  if (m) return endOfMonth(fullYear(Number(m[2])), Number(m[1]));

  m = value.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s\-]+([a-z]+)\.?,?[\s\-]+(\d{2}|\d{4})$/i);
  if (m) {
    const month = MONTHS[m[2].toLowerCase().slice(0, 3)];
    return month ? toIso(fullYear(Number(m[3])), month, Number(m[1])) : null;
  }

  m = value.match(/^([a-z]+)\.?[\s\-]+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i);
  if (m) {
    const month = MONTHS[m[1].toLowerCase().slice(0, 3)];
    return month ? toIso(Number(m[3]), month, Number(m[2])) : null;
  }

  m = value.match(/^([a-z]+)\.?[\s\-]+(\d{2}|\d{4})$/i);
  if (m) {
    const month = MONTHS[m[1].toLowerCase().slice(0, 3)];
    return month ? endOfMonth(fullYear(Number(m[2])), month) : null;
  }

  if (/^\d+(\.\d+)?$/.test(value)) return isBareYear(Number(value)) ? null : excelSerialToIso(Number(value));
  return null;
}

function isBareYear(value: number): boolean {
  return Number.isInteger(value) && value >= 1900 && value <= 2200;
}

export function normalizeText(value: string | null | undefined): string {
  return String(value ?? "").trim().replace(/\s+/g, " ");
}

export function normalizeKey(value: string | null | undefined): string {
  return normalizeText(value).toLowerCase();
}

/** Accepts "First Last", "First Middle Last" or "Last, First". */
export function splitEmployeeName(fullName: string): { firstName: string; lastName: string } {
  const name = normalizeText(fullName);
  if (name.includes(",")) {
    const [last, ...rest] = name.split(",");
    return { firstName: normalizeText(rest.join(" ")), lastName: normalizeText(last) };
  }
  const parts = name.split(" ");
  if (parts.length < 2) return { firstName: name, lastName: "" };
  return { firstName: parts.slice(0, -1).join(" "), lastName: parts[parts.length - 1] };
}

export function buildCertificationName(scheme: string, category: string, variant: string): string {
  return [scheme, category, variant].map(normalizeText).filter(Boolean).join(" - ");
}

/** Turns spreadsheet rows (first row = headers) into import rows. */
export function rowsFromTable(table: (string | number | null | undefined)[][]): {
  rows: TrainingImportRow[];
  missing: string[];
} {
  if (table.length === 0) return { rows: [], missing: ["Employee Name", "Category", "Expiry Date"] };
  const { mapping, missing } = mapHeaders(table[0].map((h) => String(h ?? "")));
  if (missing.length > 0) return { rows: [], missing };

  const cell = (row: (string | number | null | undefined)[], field: TrainingImportField, isDate = false): string => {
    const index = mapping[field];
    if (index === undefined) return "";
    const value = row[index];
    if (value === null || value === undefined) return "";
    if (typeof value === "number") {
      return isDate ? normalizeDate(value) ?? String(value) : String(value);
    }
    return normalizeText(String(value));
  };

  const rows: TrainingImportRow[] = [];
  table.slice(1).forEach((row, i) => {
    if (!row.some((value) => normalizeText(String(value ?? "")) !== "")) return;
    const employeeName =
      cell(row, "employeeName") || normalizeText(`${cell(row, "firstName")} ${cell(row, "lastName")}`);
    rows.push({
      rowNumber: i + 2,
      employeeName,
      jobRole: cell(row, "jobRole"),
      scheme: cell(row, "scheme"),
      category: cell(row, "category"),
      variant: cell(row, "variant"),
      cardNumber: cell(row, "cardNumber"),
      issueDate: cell(row, "issueDate", true),
      expiryDate: cell(row, "expiryDate", true),
      notes: cell(row, "notes"),
    });
  });
  return { rows, missing: [] };
}

/** Days from `today` (YYYY-MM-DD) until `date` (YYYY-MM-DD); negative once expired. */
export function daysBetween(today: string, date: string): number {
  const a = Date.parse(`${today}T00:00:00Z`);
  const b = Date.parse(`${date}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

/** Today's date (YYYY-MM-DD) in the UK, so expiry checks don't shift by a day around midnight in BST. */
export function londonToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export const EXPIRING_SOON_DAYS = 30;

export type CertificationExpiryStatus = "Valid" | "Expiring Soon" | "Expired";

/** Same rule as the training matrix UI: expired before today, expiring soon within 30 days. */
export function certificationStatusFor(expiryDate: string, today: string): CertificationExpiryStatus {
  const days = daysBetween(today, expiryDate.slice(0, 10));
  if (days < 0) return "Expired";
  if (days <= EXPIRING_SOON_DAYS) return "Expiring Soon";
  return "Valid";
}

// Text starting with one of these can run as a formula when the CSV is opened in Excel/Sheets.
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function csvCell(cell: string | number | null | undefined): string {
  let text = String(cell ?? "");
  if (typeof cell === "string" && FORMULA_PREFIX.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
