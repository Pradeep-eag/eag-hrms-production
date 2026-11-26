
import {
  employeeWorkbookRowFromArray,
  validateEmployeeWorkbookHeaders,
  type EmployeeWorkbookRow,
} from "@/lib/employee-workbook";

export const MAX_EMPLOYEE_MASTER_ROWS = 100;

export type EmployeeMasterImportRow = {
  rowNumber: number;
  employeeId: string;
  data: EmployeeWorkbookRow;
};

const TEMPLATE_REFERENCE_COLUMNS = new Set([
  8,  // Emp Status
  9,  // Employment Type
  85, // Present address instruction
  92, // Permanent address instruction
]);

const TEMPLATE_STATUSES = new Set([
  "Active",
  "Inactive",
  "Resigned",
  "Sabbatical leave",
  "Offered",
]);

const TEMPLATE_EMPLOYMENT_TYPES = new Set([
  "Permanent",
  "Contract",
  "Sub-Contract",
  "Intern",
]);

const PRESENT_ADDRESS_INSTRUCTION =
  "Collatted address from all the further Present address";

const PERMANENT_ADDRESS_INSTRUCTION =
  "Collatted address from all the further permanent address";

function cellText(value: unknown): string {
  return String(value ?? "").trim();
}

function isBlankRow(cells: unknown[]): boolean {
  return !cells.some((cell) => cellText(cell) !== "");
}

/**
 * The supplied Excel template uses rows 2–6 for dropdown/reference
 * values and address instructions.
 *
 * These rows have no Employee ID and contain values only in the
 * four reference columns listed above.
 */
function isTemplateReferenceRow(cells: unknown[]): boolean {
  const populatedIndexes = cells
    .map((cell, index) => (cellText(cell) ? index : -1))
    .filter((index) => index >= 0);

  if (populatedIndexes.length === 0) return false;

  if (
    populatedIndexes.some(
      (index) => !TEMPLATE_REFERENCE_COLUMNS.has(index)
    )
  ) {
    return false;
  }

  const status = cellText(cells[8]);
  const employmentType = cellText(cells[9]);
  const presentAddress = cellText(cells[85]);
  const permanentAddress = cellText(cells[92]);

  if (status && !TEMPLATE_STATUSES.has(status)) return false;

  if (
    employmentType &&
    !TEMPLATE_EMPLOYMENT_TYPES.has(employmentType)
  ) {
    return false;
  }

  if (
    presentAddress &&
    presentAddress !== PRESENT_ADDRESS_INSTRUCTION
  ) {
    return false;
  }

  if (
    permanentAddress &&
    permanentAddress !== PERMANENT_ADDRESS_INSTRUCTION
  ) {
    return false;
  }

  return true;
}

/**
 * Parses the complete worksheet using the original 167-column
 * positional mapping.
 *
 * The original Excel headings are validated exactly before any
 * employee data is processed.
 */
export function parseEmployeeMasterSheet(
  sheetRows: unknown[][]
): EmployeeMasterImportRow[] {
  if (sheetRows.length === 0) {
    throw new Error("The workbook is empty.");
  }

  validateEmployeeWorkbookHeaders(sheetRows[0]);

  const result: EmployeeMasterImportRow[] = [];

  for (let index = 1; index < sheetRows.length; index++) {
    const cells = sheetRows[index];

    if (!cells || isBlankRow(cells)) continue;

    const data = employeeWorkbookRowFromArray(cells);

    // Ignore only the known reference rows from the supplied template.
    if (!data.employeeID && isTemplateReferenceRow(cells)) {
      continue;
    }

    result.push({
      rowNumber: index + 1,
      employeeId: data.employeeID ?? "",
      data,
    });
  }

  if (result.length === 0) {
    throw new Error(
      "No employee records were found. Please check the Employee ID column."
    );
  }

  if (result.length > MAX_EMPLOYEE_MASTER_ROWS) {
    throw new Error(
      `A maximum of ${MAX_EMPLOYEE_MASTER_ROWS} employee records can be processed at once.`
    );
  }

  return result;
}

/**
 * Team Lead and Team Manager are single columns in the original
 * workbook. Their cell value must contain both pieces of information:
 *
 * EAG001 - Rahul Sharma
 *
 * The ID is used for lookup. The name is checked against the
 * employee record before its MongoDB reference is saved.
 */
export function parseEmployeeReferenceCell(
  value: string
): { employeeId: string; employeeName: string } | null {
  const input = value.trim();

  // Blank means leave the existing relationship unchanged.
  if (!input) return null;

  const separatorIndex = input.lastIndexOf(" - ");

  if (separatorIndex <= 0) {
    throw new Error(
      'Expected "Employee ID - Employee Name", for example "EAG001 - Rahul Sharma".'
    );
  }

  const employeeId = input.slice(0, separatorIndex).trim();
  const employeeName = input.slice(separatorIndex + 3).trim();

  if (!employeeId || !employeeName) {
    throw new Error(
      'Both Employee ID and Employee Name are required. Expected "Employee ID - Employee Name".'
    );
  }

  return { employeeId, employeeName };
}
