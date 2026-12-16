import type { EmployeeWorkbookRow } from "@/lib/employee-workbook";
import {
  validateSalary,
  type SalaryLine,
} from "@/lib/payroll";

type ExistingSalary = {
  basic: number;
  allowances: SalaryLine[];
  deductions: SalaryLine[];
  paymentMode: string;
  bankName?: string;
  accountNumber?: string;
  ifsc?: string;
};

const ALLOWANCE_FIELDS = [
  ["monthlyHRA", "HRA"],
  ["monthlyStatutoryBonusIfApplicable", "Statutory Bonus"],
  ["monthlyConveyance", "Conveyance"],
  ["monthlyMedical", "Medical"],
  ["monthlyLunch", "Lunch"],
  ["monthlyTelephoneInternet", "Telephone/Internet"],
  ["monthlySpecialProjectBenefits", "Special/Project Benefits"],
  ["monthlyOthers", "Others"],
] as const;

const DEDUCTION_FIELDS = [
  ["monthlyEmployeeContributionOfPF", "Employee PF"],
  ["monthlyESI", "ESI"],
  ["monthlyProfessionalTax", "Professional Tax"],
] as const;

const COMPONENT_FIELDS = [
  "monthlyBasic",
  ...ALLOWANCE_FIELDS.map(([key]) => key),
  ...DEDUCTION_FIELDS.map(([key]) => key),
] as const;

function populated(value: string | undefined): boolean {
  return value !== undefined && value.trim() !== "";
}

function parseAmount(
  value: string,
  label: string
): { value: number } | { error: string } {
  const normalized = value.replace(/,/g, "").trim();

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return { error: `${label} must be a non-negative amount with at most 2 decimal places.` };
  }

  const amount = Number(normalized);

  if (!Number.isFinite(amount) || amount > 100_000_000) {
    return { error: `${label} is outside the permitted salary amount range.` };
  }

  return { value: amount };
}

function mergeLine(
  lines: SalaryLine[],
  name: string,
  amount: number
): SalaryLine[] {
  const index = lines.findIndex(
    (line) => line.name.trim().toLowerCase() === name.toLowerCase()
  );

  if (index === -1) {
    return [...lines, { name, amount }];
  }

  return lines.map((line, lineIndex) =>
    lineIndex === index ? { ...line, amount } : line
  );
}

/**
 * Builds a new salary revision from populated monthly workbook fields.
 *
 * Blank cells preserve existing values. Populated zero values are applied.
 * Existing salary lines not represented in the workbook are preserved.
 * The caller must separately check permissions, employee status,
 * date-of-joining, duplicate effective dates and transaction safety.
 */
export function buildEmployeeMasterSalary(
  row: EmployeeWorkbookRow,
  existing: ExistingSalary | null | undefined
):
  | { data: NonNullable<ReturnType<typeof validateSalary>["data"]> }
  | { error: string }
  | null {
  const hasComponents = COMPONENT_FIELDS.some((key) =>
    populated(row[key])
  );

  const hasEffectiveDate = populated(
    row.salaryEffectiveDateFYPresent
  );

  if (!hasComponents && !hasEffectiveDate) {
    return null;
  }

  if (!hasComponents) {
    return {
      error: "A salary effective date was supplied without any monthly salary components.",
    };
  }

  if (!hasEffectiveDate) {
    return {
      error: "A salary effective date is required when monthly salary components are supplied.",
    };
  }

  if (!existing) {
    return {
      error: "No existing salary structure was found. Create the employee's initial salary structure through the payroll workflow before importing a salary revision.",
    };
  }

  let basic = existing.basic;

  if (populated(row.monthlyBasic)) {
    const parsed = parseAmount(row.monthlyBasic!, "Monthly Basic");

    if ("error" in parsed) return parsed;

    if (parsed.value <= 0) {
      return { error: "Monthly Basic must be greater than zero." };
    }

    basic = parsed.value;
  }

  let allowances = [...(existing.allowances ?? [])];
  let deductions = [...(existing.deductions ?? [])];

  for (const [key, name] of ALLOWANCE_FIELDS) {
    const raw = row[key];

    if (!populated(raw)) continue;

    const parsed = parseAmount(raw!, name);

    if ("error" in parsed) return parsed;

    allowances = mergeLine(allowances, name, parsed.value);
  }

  for (const [key, name] of DEDUCTION_FIELDS) {
    const raw = row[key];

    if (!populated(raw)) continue;

    const parsed = parseAmount(raw!, name);

    if ("error" in parsed) return parsed;

    deductions = mergeLine(deductions, name, parsed.value);
  }

  const validation = validateSalary({
    effectiveFrom: row.salaryEffectiveDateFYPresent,
    basic,
    allowances,
    deductions,
    paymentMode: existing.paymentMode,
    bankName: existing.bankName,
    accountNumber: existing.accountNumber,
    ifsc: existing.ifsc,
  });

  if (!validation.data) {
    return {
      error: validation.error ?? "Salary validation failed.",
    };
  }

  return { data: validation.data };
}

