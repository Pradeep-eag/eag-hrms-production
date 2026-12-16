import {
  parseEmployeeReferenceCell,
  type EmployeeMasterImportRow,
} from "@/lib/employee-master-import";
import type { EmployeeWorkbookKey } from "@/lib/employee-workbook";

export type EmployeeMasterValidationIssue = {
  rowNumber: number;
  field: string;
  message: string;
};

const SENSITIVE_FIELDS: readonly EmployeeWorkbookKey[] = [
  "panForIndiaEmploymentOnly",
  "aadhaarForIndiaEmploymentOnly",
  "ssnForUSEmploymentOnly",
  "employmentCardNoForUSEmploymentOnly",
  "passportNo",
  "otherID",
  "otherID_2",
  "otherID_3",
  "otherID_4",
  "oldUANNoForIndiaEmploymentOnly",
  "idCardsAadhaarPANVoterID",
];

const EXIT_FIELDS: readonly EmployeeWorkbookKey[] = [
  "empStatus",
  "resignationDate",
  "exitDate",
  "exitType",
  "exitReason",
  "exitComments",
  "noticePeriodServed",
];

export function validateEmployeeMasterRows(
  rows: EmployeeMasterImportRow[]
): EmployeeMasterValidationIssue[] {
  const issues: EmployeeMasterValidationIssue[] = [];
  const seenEmployeeIds = new Map<string, number>();

  for (const row of rows) {
    const employeeId = row.employeeId.trim();
    const normalizedId = employeeId.toUpperCase();

    if (!employeeId) {
      issues.push({
        rowNumber: row.rowNumber,
        field: "Employee ID",
        message: "Employee ID is required. This import only updates existing employees.",
      });
    } else {
      const previousRow = seenEmployeeIds.get(normalizedId);

      if (previousRow !== undefined) {
        issues.push({
          rowNumber: row.rowNumber,
          field: "Employee ID",
          message: `Duplicate Employee ID "${employeeId}". It also appears on row ${previousRow}.`,
        });
      } else {
        seenEmployeeIds.set(normalizedId, row.rowNumber);
      }
    }

    for (const field of SENSITIVE_FIELDS) {
      if (row.data[field]?.trim()) {
        issues.push({
          rowNumber: row.rowNumber,
          field,
          message:
            "This sensitive identifier/document field cannot be updated through the Employee Master Workbook.",
        });
      }
    }

    for (const field of EXIT_FIELDS) {
      if (row.data[field]?.trim()) {
        issues.push({
          rowNumber: row.rowNumber,
          field,
          message:
            "Employment status and exit details cannot be changed through this workbook import. Use the authorized employee exit workflow.",
        });
      }
    }

    for (const field of ["teamLead", "teamManager"] as const) {
      const value = row.data[field];

      if (!value) continue;

      try {
        const reference = parseEmployeeReferenceCell(value);

        if (
          reference &&
          employeeId &&
          reference.employeeId.toUpperCase() === normalizedId
        ) {
          issues.push({
            rowNumber: row.rowNumber,
            field,
            message: "An employee cannot be their own Team Lead or Team Manager.",
          });
        }
      } catch (error) {
        issues.push({
          rowNumber: row.rowNumber,
          field,
          message:
            error instanceof Error
              ? error.message
              : "Invalid employee reference.",
        });
      }
    }
  }

  return issues;
}
