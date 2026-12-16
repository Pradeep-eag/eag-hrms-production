// The employee details spreadsheet (bulk update), shared by the browser and the
// server. No database code and no Excel library here.

export const DETAIL_COLUMNS = [
  { key: "employeeId", header: "Employee ID" },
  { key: "firstName", header: "First Name" },
  { key: "lastName", header: "Last Name" },
  { key: "email", header: "Official Email" },
  { key: "phoneNumber", header: "Phone" },
  { key: "personalEmail", header: "Personal Email" },
  { key: "gender", header: "Gender" },
  { key: "dateOfBirth", header: "Date of Birth" },
  { key: "dateOfJoining", header: "Date of Joining" },
  { key: "employmentType", header: "Employment Type" },
  { key: "department", header: "Department" },
  { key: "designation", header: "Designation" },
  { key: "reportingManager", header: "Team Manager ID" },
  { key: "workLocation", header: "Work Location" },
  { key: "address", header: "Address" },
  { key: "emergencyName", header: "Emergency Contact Name" },
  { key: "emergencyRelationship", header: "Emergency Contact Relationship" },
  { key: "emergencyPhone", header: "Emergency Contact Phone" },
  { key: "emergencyAltPhone", header: "Emergency Contact Alternate Phone" },
  { key: "bankHolder", header: "Bank Account Holder" },
  { key: "bankName", header: "Bank Name" },
  { key: "bankAccount", header: "Bank Account Number" },
  { key: "bankIfsc", header: "IFSC" },
  { key: "bankBranch", header: "Bank Branch" },
  { key: "bankAccountType", header: "Bank Account Type" },
] as const;

// Bank columns: saved as the employee's bank details (all of them are needed
// the first time; afterwards any one can be changed)
export const BANK_KEYS = ["bankHolder", "bankName", "bankAccount", "bankIfsc", "bankBranch", "bankAccountType"] as const;

export type DetailKey = (typeof DETAIL_COLUMNS)[number]["key"];
export type DetailRow = Partial<Record<DetailKey, string>>;

export const MAX_DETAIL_ROWS = 500;
export const DATE_KEYS: DetailKey[] = ["dateOfBirth", "dateOfJoining"];

const LABELS = Object.fromEntries(DETAIL_COLUMNS.map((c) => [c.key, c.header])) as Record<DetailKey, string>;
export const labelOf = (key: string) => LABELS[key as DetailKey] ?? key;

// "Official Email", "official_email" and "OFFICIAL EMAIL " all match
const normalise = (header: string) => header.toLowerCase().replace(/[^a-z0-9]/g, "");
const BY_HEADER = new Map<string, DetailKey>(DETAIL_COLUMNS.map((c) => [normalise(c.header), c.key]));
BY_HEADER.set("email", "email");
BY_HEADER.set("phonenumber", "phoneNumber");
BY_HEADER.set("reportingmanager", "reportingManager");
// Files made before the column was renamed still work
BY_HEADER.set("reportingmanagerid", "reportingManager");
BY_HEADER.set("teammanager", "reportingManager");
BY_HEADER.set("dob", "dateOfBirth");
BY_HEADER.set("joiningdate", "dateOfJoining");

export function columnKey(header: string): DetailKey | undefined {
  return BY_HEADER.get(normalise(header));
}

const pad = (n: number) => String(n).padStart(2, "0");

// Excel stores dates as day numbers (1 = 1 Jan 1900); people also type them as
// text. Returns "YYYY-MM-DD", or null when the value is not a valid date.
export function toIsoDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  if (typeof value === "number" && value > 0 && value < 100000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86_400_000);
    return d.toISOString().slice(0, 10);
  }
  if (typeof value !== "string") return null;
  const s = value.trim();
  let y: number, m: number, d: number;
  let match = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/); // 2026-01-15
  if (match) [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) {
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])]; // 15-01-2026 (day first, as in India)
  } else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

// One spreadsheet row ({ header: cell }) → { key: text }. Unknown columns and
// empty cells are dropped: an empty cell means "leave this as it is".
export function rowFromSheet(raw: Record<string, unknown>): DetailRow {
  const row: DetailRow = {};
  for (const [header, cell] of Object.entries(raw)) {
    const key = columnKey(header);
    if (!key || cell === null || cell === undefined || String(cell).trim() === "") continue;
    if (DATE_KEYS.includes(key)) {
      const iso = toIsoDate(cell);
      row[key] = iso ?? String(cell).trim(); // the server reports invalid dates
      continue;
    }
    // Excel keeps only 15 digits of a number: a long account number typed into
    // a number cell comes back rounded. Flag it instead of saving wrong digits.
    if (typeof cell === "number" && !Number.isSafeInteger(cell)) {
      row[key] = "rounded by Excel";
      continue;
    }
    const text = (cell instanceof Date ? toIsoDate(cell) ?? "" : String(cell)).trim();
    if (text) row[key] = text;
  }
  return row;
}
