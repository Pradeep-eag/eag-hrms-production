import * as XLSX from "@stackline/xlsx";
import {
  employeeWorkbookRowsFromArray,
} from "@/lib/employee-workbook";
import {
  validateEmployeeDetailsWorkbookRow,
} from "@/lib/employee-details-request-validation";

const EXPECTED_SHEET_NAME = "Employee Master";

export type ParsedEmployeeDetailsWorkbook = {
  requestedChanges: Record<string, unknown>;
  errors: Record<string, string>;
};

function rejectFormulas(worksheet: XLSX.WorkSheet): void {
  const reference = worksheet["!ref"];

  if (!reference) {
    throw new Error("The Employee Master worksheet is empty.");
  }

  const range = XLSX.utils.decode_range(reference);

  for (let row = range.s.r; row <= range.e.r; row += 1) {
    for (let column = range.s.c; column <= range.e.c; column += 1) {
      const address = XLSX.utils.encode_cell({ r: row, c: column });
      const cell = worksheet[address];

      if (cell && typeof cell === "object" && "f" in cell && cell.f) {
        throw new Error(
          `Formulas are not allowed in this workbook (cell ${address}). Please enter values instead.`
        );
      }
    }
  }
}

export function parseEmployeeDetailsWorkbook(
  bytes: Buffer
): ParsedEmployeeDetailsWorkbook {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0) {
    throw new Error("The uploaded workbook is empty.");
  }

  let workbook: XLSX.WorkBook;

  try {
    workbook = XLSX.read(bytes, {
      type: "buffer",
      cellDates: true,
      cellFormula: true,
      WTF: true,
    });
  } catch {
    throw new Error(
      "The uploaded file is not a valid Excel workbook. Please download a fresh template and try again."
    );
  }

  if (
    workbook.SheetNames.length !== 1 ||
    workbook.SheetNames[0] !== EXPECTED_SHEET_NAME
  ) {
    throw new Error(
      'The workbook must contain exactly one worksheet named "Employee Master".'
    );
  }

  const worksheet = workbook.Sheets[EXPECTED_SHEET_NAME];

  if (!worksheet) {
    throw new Error('The "Employee Master" worksheet is missing.');
  }

  rejectFormulas(worksheet);

  const sheetRows = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    raw: true,
    rawNumbers: true,
    defval: "",
    blankrows: true,
    UTC: true,
  });

  let employeeRows: Record<string, string>[];

  try {
    employeeRows = employeeWorkbookRowsFromArray(
      sheetRows as unknown[][]
    );
  } catch (error) {
    throw new Error(
      error instanceof Error
        ? error.message
        : "The workbook headings or data are invalid."
    );
  }

  if (employeeRows.length !== 1) {
    throw new Error(
      "Please submit exactly one employee data row beneath the column headings."
    );
  }

  const validation = validateEmployeeDetailsWorkbookRow(employeeRows[0]);

  if (Object.keys(validation.errors).length > 0) {
    return {
      requestedChanges: {},
      errors: validation.errors,
    };
  }

  return {
    requestedChanges: validation.requestedChanges,
    errors: {},
  };
}
