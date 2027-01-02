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

  { key: "presentDoorNoFloor", header: "Present Address - Door No / Floor" },
  { key: "presentMainCross", header: "Present Address - Main / Cross" },
  { key: "presentLocalityLandmark", header: "Present Address - Locality / Landmark" },
  { key: "presentCity", header: "Present Address - City" },
  { key: "presentPinCode", header: "Present Address - PIN Code" },
  { key: "presentState", header: "Present Address - State" },

  { key: "permanentDoorNoFloor", header: "Permanent Address - Door No / Floor" },
  { key: "permanentMainCross", header: "Permanent Address - Main / Cross" },
  { key: "permanentLocalityLandmark", header: "Permanent Address - Locality / Landmark" },
  { key: "permanentCity", header: "Permanent Address - City" },
  { key: "permanentPinCode", header: "Permanent Address - PIN Code" },
  { key: "permanentState", header: "Permanent Address - State" },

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

export const BANK_KEYS = [
  "bankHolder",
  "bankName",
  "bankAccount",
  "bankIfsc",
  "bankBranch",
  "bankAccountType",
] as const;

export const STRUCTURED_ADDRESS_KEYS = [
  "presentDoorNoFloor",
  "presentMainCross",
  "presentLocalityLandmark",
  "presentCity",
  "presentPinCode",
  "presentState",
  "permanentDoorNoFloor",
  "permanentMainCross",
  "permanentLocalityLandmark",
  "permanentCity",
  "permanentPinCode",
  "permanentState",
] as const;

export type DetailKey = (typeof DETAIL_COLUMNS)[number]["key"];
export type DetailRow = Partial<Record<DetailKey, string>>;

export const MAX_DETAIL_ROWS = 500;
export const DATE_KEYS: DetailKey[] = ["dateOfBirth", "dateOfJoining"];

const LABELS = Object.fromEntries(
  DETAIL_COLUMNS.map((column) => [column.key, column.header])
) as Record<DetailKey, string>;

export const labelOf = (key: string) =>
  LABELS[key as DetailKey] ?? key;

const normalise = (header: string) =>
  header
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const BY_HEADER = new Map<string, DetailKey>(
  DETAIL_COLUMNS.map((column) => [
    normalise(column.header),
    column.key,
  ])
);

const HEADER_ALIASES: Partial<Record<DetailKey, string[]>> = {
  employeeId: [
    "emp id", "empid", "employee code", "employee code id",
    "employee number", "employee no", "employee no.",
    "staff id", "staff code", "staff number", "personnel id",
    "personnel number", "worker id", "associate id",
    "associate number", "eag employee id",
  ],

  firstName: [
    "given name", "employee first name", "employee firstname",
    "forename", "first name of employee",
  ],

  lastName: [
    "surname", "family name", "employee last name",
    "employee lastname", "last name of employee",
  ],

  email: [
    "email", "email id", "official email id",
    "official email address", "eag email id", "eag email",
    "company email", "company email id", "work email",
    "work email address", "corporate email", "corporate email id",
  ],

  phoneNumber: [
    "mobile", "mobile number", "mobile no", "mobile no.",
    "employee mobile", "employee mobile no", "employee mobile number",
    "contact number", "contact no", "personal mobile",
    "personal mobile number", "phone number", "phone no",
    "telephone number", "primary contact number",
  ],

  personalEmail: [
    "personal email id", "personal email address",
    "private email", "private email id",
  ],

  gender: ["sex", "employee gender"],

  dateOfBirth: [
    "dob", "birth date", "birthday", "employee dob",
    "employee date of birth",
  ],

  dateOfJoining: [
    "doj", "joining date", "join date", "date joined",
    "employment start date", "start date",
    "employee joining date", "eag doj",
  ],

  employmentType: [
    "employee type", "type of employment", "job type",
    "employment category", "worker type",
  ],

  department: [
    "department name", "dept", "dept name",
    "business department", "employee department",
  ],

  designation: [
    "job title", "position", "designation name",
    "current designation", "current job title", "employee designation",
  ],

  reportingManager: [
    "reporting manager", "reporting manager id",
    "reporting manager employee id", "reporting manager code",
    "manager id", "manager employee id", "team manager",
    "team manager id", "supervisor id", "supervisor employee id",
    "line manager id",
  ],

  workLocation: [
    "location", "office location", "base location",
    "work city", "office city", "branch location",
    "employee location", "workplace",
  ],

  address: [
    "residential address", "current address", "present address",
    "home address", "employee address", "communication address",
    "correspondence address", "full address",
  ],

  presentDoorNoFloor: [
    "present door no", "present door number", "present floor",
    "present door no floor", "present address door number",
    "present address door no floor", "present address house number",
    "present house number", "present flat number",
  ],

  presentMainCross: [
    "present main", "present cross", "present main cross",
    "present main road", "present cross road",
    "present address main cross", "present address street",
    "present street",
  ],

  presentLocalityLandmark: [
    "present locality", "present landmark",
    "present locality landmark", "present address locality",
    "present address landmark", "present area",
    "present address area",
  ],

  presentCity: [
    "present city", "present address city",
    "present town", "present address town",
  ],

  presentPinCode: [
    "present pin", "present pincode", "present pin code",
    "present postal code", "present zip code",
    "present address pin code", "present address pincode",
  ],

  presentState: [
    "present state", "present address state", "present province",
  ],

  permanentDoorNoFloor: [
    "permanent door no", "permanent door number", "permanent floor",
    "permanent door no floor", "permanent address door number",
    "permanent address door no floor",
    "permanent address house number", "permanent house number",
    "permanent flat number",
  ],

  permanentMainCross: [
    "permanent main", "permanent cross", "permanent main cross",
    "permanent main road", "permanent cross road",
    "permanent address main cross", "permanent address street",
    "permanent street",
  ],

  permanentLocalityLandmark: [
    "permanent locality", "permanent landmark",
    "permanent locality landmark", "permanent address locality",
    "permanent address landmark", "permanent area",
    "permanent address area",
  ],

  permanentCity: [
    "permanent city", "permanent address city",
    "permanent town", "permanent address town",
  ],

  permanentPinCode: [
    "permanent pin", "permanent pincode", "permanent pin code",
    "permanent postal code", "permanent zip code",
    "permanent address pin code", "permanent address pincode",
  ],

  permanentState: [
    "permanent state", "permanent address state",
    "permanent province",
  ],

  emergencyName: [
    "emergency contact", "emergency contact person",
    "emergency contact name", "emergency person name",
    "name of emergency contact",
  ],

  emergencyRelationship: [
    "emergency contact relation", "emergency contact relationship",
    "emergency relationship", "relation with emergency contact",
  ],

  emergencyPhone: [
    "emergency contact number", "emergency contact no",
    "emergency contact phone", "emergency phone",
    "emergency mobile", "emergency mobile number",
    "primary emergency number",
  ],

  emergencyAltPhone: [
    "alternate emergency contact", "alternate emergency number",
    "alternate emergency phone", "emergency alternate number",
    "emergency contact alternate number",
    "emergency contact alternate phone number",
    "secondary emergency number",
  ],

  bankHolder: [
    "account holder", "account holder name",
    "bank account holder", "bank account holder name",
    "name as per bank account", "beneficiary name",
  ],

  bankName: ["name of bank", "employee bank name"],

  bankAccount: [
    "account number", "account no", "account no.",
    "bank account no", "bank account number",
    "bank a/c number", "bank account", "a/c number",
    "ac number", "beneficiary account number",
  ],

  bankIfsc: [
    "ifsc code", "ifsc transfer code", "bank ifsc",
    "bank ifsc code", "ifsc number",
  ],

  bankBranch: [
    "branch", "bank branch name", "branch name", "bank branch",
  ],

  bankAccountType: [
    "account type", "bank account type", "type of account",
    "savings or current account",
  ],
};

for (const [key, aliases] of Object.entries(HEADER_ALIASES) as [
  DetailKey,
  string[],
][]) {
  for (const alias of aliases) {
    const normalizedAlias = normalise(alias);
    const existing = BY_HEADER.get(normalizedAlias);

    if (existing && existing !== key) {
      throw new Error(
        `Duplicate employee detail heading alias: "${alias}"`
      );
    }

    BY_HEADER.set(normalizedAlias, key);
  }
}

export type HeaderResolution =
  | { status: "exact" | "intelligent"; key: DetailKey }
  | { status: "ambiguous"; candidates: DetailKey[]; reason: string }
  | { status: "unmatched" };

export interface HeaderInspection {
  header: string;
  resolution: HeaderResolution;
}

const HEADER_STOP_WORDS = new Set([
  "a", "an", "the", "of", "for", "and", "with", "as", "per", "to",
  "employee", "employees", "details", "information", "info",
]);

const TOKEN_SYNONYMS: Record<string, string> = {
  emp: "employee",
  staff: "employee",
  personnel: "employee",
  associate: "employee",
  worker: "employee",
  dob: "birth",
  birthday: "birth",
  doj: "joining",
  join: "joining",
  mobile: "phone",
  telephone: "phone",
  contact: "phone",
  dept: "department",
  title: "designation",
  position: "designation",
  supervisor: "manager",
  lead: "manager",
  town: "city",
  pin: "postal",
  pincode: "postal",
  zipcode: "postal",
  zip: "postal",
  postalcode: "postal",
  house: "door",
  flat: "door",
  apartment: "door",
  road: "street",
  cross: "street",
  main: "street",
  area: "locality",
  landmark: "locality",
  province: "state",
  acct: "account",
  beneficiary: "holder",
  relation: "relationship",
  secondary: "alternate",
  private: "personal",
  corporate: "official",
  company: "official",
};

function tokensForHeader(header: string): Set<string> {
  const words = header
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/([a-z])([0-9])/g, "$1 $2")
    .replace(/([0-9])([a-z])/g, "$1 $2")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  return new Set(
    words
      .filter((word) => !HEADER_STOP_WORDS.has(word))
      .map((word) => TOKEN_SYNONYMS[word] ?? word)
  );
}

function containsAll(tokens: Set<string>, ...required: string[]): boolean {
  return required.every((word) => tokens.has(word));
}

function containsAny(tokens: Set<string>, ...alternatives: string[]): boolean {
  return alternatives.some((word) => tokens.has(word));
}

function intelligentCandidates(header: string): DetailKey[] {
  const tokens = tokensForHeader(header);
  const found = new Set<DetailKey>();
  const add = (key: DetailKey) => found.add(key);

  // Employee identity and names.
  if (
    containsAll(tokens, "employee", "id") ||
    containsAll(tokens, "employee", "code") ||
    containsAll(tokens, "employee", "number") ||
    containsAll(tokens, "staff", "id")
  ) add("employeeId");

  if (containsAll(tokens, "first", "name") || tokens.has("forename")) add("firstName");
  if (
    containsAll(tokens, "last", "name") ||
    tokens.has("surname") ||
    containsAll(tokens, "family", "name")
  ) add("lastName");

  // Email and telephone fields.
  if (tokens.has("email")) {
    if (tokens.has("personal")) add("personalEmail");
    else if (containsAny(tokens, "official", "company", "corporate", "work")) add("email");
  }

  if (tokens.has("phone") && !tokens.has("emergency")) {
    if (tokens.has("personal")) add("phoneNumber");
    else add("phoneNumber");
  }

  if (tokens.has("gender") || tokens.has("sex")) add("gender");

  // Dates: require the date concept plus the specific event.
  if ((tokens.has("birth") || tokens.has("born")) && containsAny(tokens, "date", "birth")) add("dateOfBirth");
  if (tokens.has("joining") && containsAny(tokens, "date", "joining")) add("dateOfJoining");

  if (containsAll(tokens, "employment", "type") || containsAll(tokens, "job", "type")) add("employmentType");
  if (tokens.has("department")) add("department");
  if (tokens.has("designation")) add("designation");

  // Manager: a name is not a safe substitute for the Employee ID expected by this field.
  if (tokens.has("manager") && containsAny(tokens, "id", "code", "number")) add("reportingManager");
  if (tokens.has("manager") && tokens.has("name")) add("reportingManager");

  if (tokens.has("location") && containsAny(tokens, "work", "office", "city", "base")) add("workLocation");

  // Address matching always requires a present/permanent qualifier for structured fields.
  const present = tokens.has("present");
  const permanent = tokens.has("permanent");
  const residential = tokens.has("residential") || tokens.has("home");
  const addressSide = present ? "present" : permanent ? "permanent" : undefined;

  if (addressSide) {
    if (tokens.has("door") || tokens.has("floor")) add(`${addressSide}DoorNoFloor` as DetailKey);
    if (tokens.has("street")) add(`${addressSide}MainCross` as DetailKey);
    if (tokens.has("locality")) add(`${addressSide}LocalityLandmark` as DetailKey);
    if (tokens.has("city")) add(`${addressSide}City` as DetailKey);
    if (tokens.has("postal")) add(`${addressSide}PinCode` as DetailKey);
    if (tokens.has("state")) add(`${addressSide}State` as DetailKey);
  } else if (residential && tokens.has("city")) {
    add("presentCity");
    add("permanentCity");
  } else if (residential && tokens.has("postal")) {
    add("presentPinCode");
    add("permanentPinCode");
  } else if (residential && tokens.has("state")) {
    add("presentState");
    add("permanentState");
  } else if (tokens.has("address")) {
    add("address");
  }

  // Emergency contact fields.
  if (tokens.has("emergency")) {
    if (tokens.has("name") || tokens.has("person")) add("emergencyName");
    if (tokens.has("relationship")) add("emergencyRelationship");
    if (tokens.has("phone") && tokens.has("alternate")) add("emergencyAltPhone");
    else if (tokens.has("phone")) add("emergencyPhone");
  }

  // Bank details.
  if (tokens.has("ifsc")) add("bankIfsc");
  if (tokens.has("branch")) add("bankBranch");
  if (tokens.has("account") && tokens.has("holder")) add("bankHolder");
  if (tokens.has("bank") && tokens.has("name")) add("bankName");
  if (tokens.has("account") && containsAny(tokens, "number", "no")) add("bankAccount");
  if (tokens.has("account") && tokens.has("type")) add("bankAccountType");

  return [...found];
}

export function resolveColumnHeader(header: string): HeaderResolution {
  const normalized = normalise(header);
  if (!normalized) return { status: "unmatched" };

  // Level 1: exact canonical heading or explicitly registered alias.
  const exact = BY_HEADER.get(normalized);
  if (exact) return { status: "exact", key: exact };

  // Level 2: controlled synonym and phrase matching.
  const candidates = intelligentCandidates(header);
  if (candidates.length === 1) {
    const key = candidates[0];
    const tokens = tokensForHeader(header);

    if (
      key === "reportingManager" &&
      tokens.has("name") &&
      !containsAny(tokens, "id", "code", "number")
    ) {
      return {
        status: "ambiguous",
        candidates: [key],
        reason: "The heading appears to contain a manager name, but this field requires the reporting manager's Employee ID.",
      };
    }

    return { status: "intelligent", key };
  }

  // Level 3: multiple possible fields require human confirmation.
  if (candidates.length > 1) {
    return {
      status: "ambiguous",
      candidates,
      reason: "The heading could refer to more than one employee field. HR confirmation is required.",
    };
  }

  return { status: "unmatched" };
}

export function inspectSheetHeaders(headers: string[]): HeaderInspection[] {
  return headers.map((header) => ({
    header,
    resolution: resolveColumnHeader(header),
  }));
}

// Compatibility helper: only exact and unambiguous intelligent matches are
// returned. Ambiguous and unknown headings are deliberately excluded.
export function columnKey(header: string): DetailKey | undefined {
  const result = resolveColumnHeader(header);
  return result.status === "exact" || result.status === "intelligent"
    ? result.key
    : undefined;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function toIsoDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }

  if (typeof value === "number" && value > 0 && value < 100000) {
    const date = new Date(
      Date.UTC(1899, 11, 30) + Math.round(value) * 86_400_000
    );

    return date.toISOString().slice(0, 10);
  }

  if (typeof value !== "string") return null;

  const text = value.trim();

  let year: number;
  let month: number;
  let day: number;

  let match = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);

  if (match) {
    [year, month, day] = [
      Number(match[1]),
      Number(match[2]),
      Number(match[3]),
    ];
  } else if (
    (match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))
  ) {
    [day, month, year] = [
      Number(match[1]),
      Number(match[2]),
      Number(match[3]),
    ];
  } else {
    return null;
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return `${year}-${pad(month)}-${pad(day)}`;
}

export function rowFromSheet(
  raw: Record<string, unknown>
): DetailRow {
  const row: DetailRow = {};

  for (const [header, cell] of Object.entries(raw)) {
    const key = columnKey(header);

    if (
      !key ||
      cell === null ||
      cell === undefined ||
      String(cell).trim() === ""
    ) {
      continue;
    }

    if (DATE_KEYS.includes(key)) {
      const iso = toIsoDate(cell);
      row[key] = iso ?? String(cell).trim();
      continue;
    }

    if (
      typeof cell === "number" &&
      !Number.isSafeInteger(cell)
    ) {
      row[key] = "rounded by Excel";
      continue;
    }

    const text = (
      cell instanceof Date ? toIsoDate(cell) ?? "" : String(cell)
    ).trim();

    if (text) {
      row[key] = text;
    }
  }

  return row;
}