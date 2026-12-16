
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { istDate } from "@/lib/attendance";
import { salaryTotals, type SalaryLine } from "@/lib/payroll";
import {
  EMPLOYEE_WORKBOOK_COLUMNS,
  EMPLOYEE_WORKBOOK_COLUMN_COUNT,
  EMPLOYEE_WORKBOOK_HEADERS,
} from "@/lib/employee-workbook";
import Employee from "@/models/Employee";
import SalaryStructure from "@/models/SalaryStructure";
import BankAccount from "@/models/BankAccount";

type DataRecord = Record<string, unknown>;

function asRecord(value: unknown): DataRecord | null {
  if (value === null || typeof value !== "object" || value instanceof Date) {
    return null;
  }
  return value as DataRecord;
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";

  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? ""
      : value.toISOString().slice(0, 10);
  }

  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return String(value).trim();
  }

  return "";
}

function dateText(value: unknown): string {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? ""
      : value.toISOString().slice(0, 10);
  }

  if (typeof value === "string") {
    const trimmed = value.trim();

    return /^\d{4}-\d{2}-\d{2}/.test(trimmed)
      ? trimmed.slice(0, 10)
      : trimmed;
  }

  return "";
}

function personName(value: unknown): string {
  const person = asRecord(value);

  if (!person) return "";

  return [cellText(person.firstName), cellText(person.lastName)]
    .filter(Boolean)
    .join(" ");
}

function lineAmount(
  lines: SalaryLine[],
  expectedName: string
): number | "" {
  const line = lines.find(
    (item) =>
      item.name.trim().toLowerCase() === expectedName.toLowerCase()
  );

  return line ? line.amount : "";
}

function makeEmployeeRow(
  employee: DataRecord,
  salary: DataRecord | undefined,
  bank: DataRecord | undefined,
  includeSalary: boolean,
  includeBank: boolean
): string[] {
  const cells = Array<string>(EMPLOYEE_WORKBOOK_COLUMN_COUNT).fill("");

  const columnIndexes = new Map(
    EMPLOYEE_WORKBOOK_COLUMNS.map((column) => [
      column.key,
      column.index,
    ])
  );

  function set(
  key: (typeof EMPLOYEE_WORKBOOK_COLUMNS)[number]["key"],
  value: unknown
) {
    const index = columnIndexes.get(key);

    if (index === undefined) return;

    cells[index] = cellText(value);
  }

  const reportingManager = asRecord(employee.reportingManager);
  const teamLead = asRecord(employee.teamLead);
  const teamManager = asRecord(employee.teamManager);
  const designation = asRecord(employee.designation);
  const presentDetails = asRecord(employee.presentAddressDetails);
  const permanentDetails = asRecord(employee.permanentAddressDetails);
  const emergency = asRecord(employee.emergencyContact);

  // Employee identity and employment information
  set("employeeID", employee.employeeId);
  set("firstName", employee.firstName);
  set("lastName", employee.lastName);
  set("dob", dateText(employee.dateOfBirth));
  set("eagDOJ", dateText(employee.dateOfJoining));
  set("empStatus", employee.employmentStatus);
  set("employmentType", employee.employmentType);
  set("gender", employee.gender);
  set("currentDesignation", designation?.name);
  set("reportingManagerID", reportingManager?.employeeId);
  set("reportingManagerName", personName(reportingManager));
  set("teamLead", personName(teamLead));
  set("teamManager", personName(teamManager));
  set("location", employee.workLocation);
  set("eagEmailID", employee.email);
  set("personalEmailID", employee.personalEmail);

  // Present address
  set(
    "presentPermanentAddress",
    employee.presentAddress ?? employee.address
  );
  set("doorNoFloor", presentDetails?.doorNoFloor);
  set("mainCross", presentDetails?.mainCross);
  set("localityLandmark", presentDetails?.localityLandmark);
  set("city", presentDetails?.city);
  set("pinCode", presentDetails?.pinCode);
  set("state", presentDetails?.state);

  // Permanent address
  set("permanentAddress", employee.permanentAddress);
  set("doorNoFloor_2", permanentDetails?.doorNoFloor);
  set("mainCross_2", permanentDetails?.mainCross);
  set("localityLandmark_2", permanentDetails?.localityLandmark);
  set("city_2", permanentDetails?.city);
  set("pinCode_2", permanentDetails?.pinCode);
  set("state_2", permanentDetails?.state);

  // Contact information
  set("employeeMobileNo", employee.phoneNumber);
  set(
    "emergencyContactNumber1FamilyMember",
    emergency?.phoneNumber
  );
  set("nameOfPerson", emergency?.contactName);

  // Salary information: payroll managers only
  if (includeSalary && salary) {
    const basic = Number(salary.basic ?? 0);

    const allowances = Array.isArray(salary.allowances)
      ? (salary.allowances as SalaryLine[])
      : [];

    const deductions = Array.isArray(salary.deductions)
      ? (salary.deductions as SalaryLine[])
      : [];

    const totals = salaryTotals({
      basic,
      allowances,
      deductions,
    });

    set("monthlyBasic", basic);
    set("monthlyHRA", lineAmount(allowances, "HRA"));
    set(
      "monthlyStatutoryBonusIfApplicable",
      lineAmount(allowances, "Statutory Bonus")
    );
    set("monthlyConveyance", lineAmount(allowances, "Conveyance"));
    set("monthlyMedical", lineAmount(allowances, "Medical"));
    set("monthlyLunch", lineAmount(allowances, "Lunch"));
    set(
      "monthlyTelephoneInternet",
      lineAmount(allowances, "Telephone/Internet")
    );
    set(
      "monthlySpecialProjectBenefits",
      lineAmount(allowances, "Special/Project Benefits")
    );
    set("monthlyOthers", lineAmount(allowances, "Others"));

    set(
      "monthlyEmployeeContributionOfPF",
      lineAmount(deductions, "Employee PF")
    );
    set("monthlyESI", lineAmount(deductions, "ESI"));
    set(
      "monthlyProfessionalTax",
      lineAmount(deductions, "Professional Tax")
    );

    set("monthlyDeductions", totals.totalDeductions);
    set("monthlyGross", totals.gross);
    set("salaryEffectiveDateFYPresent", salary.effectiveFrom);
  }

  // Bank information: bank managers only
  if (includeBank && bank) {
    set("bankName", bank.bankName);
    set("aC", bank.accountNumber);
    set("ifscTransferCode", bank.ifsc);
  }

  return cells;
}

export async function GET() {
  try {
    const auth = await authorize(["employee.read.all"]);

    if (!auth.ok) {
      return auth.response;
    }

    const includeSalary =
      auth.user.permissions.includes("payroll.manage");

    const includeBank =
      auth.user.permissions.includes("bank.manage");

    await connectDB();

    // Export every employee record, without a status filter
    // or the import route's 100-row limit.
    const employees = (await Employee.find({})
      .sort({ employeeId: 1 })
      .populate("designation", "name")
      .populate("reportingManager", "employeeId firstName lastName")
      .populate("teamLead", "firstName lastName")
      .populate("teamManager", "firstName lastName")
      .lean()) as unknown as DataRecord[];

    const employeeIds = employees
      .map((employee) => employee._id)
      .filter(Boolean) as mongoose.Types.ObjectId[];

    const today = istDate();

    const [salaryRecords, bankRecords] = await Promise.all([
      includeSalary && employeeIds.length > 0
        ? SalaryStructure.find({
            employee: { $in: employeeIds },
            effectiveFrom: { $lte: today },
          })
            .sort({ effectiveFrom: -1 })
            .lean()
        : Promise.resolve([]),

      includeBank && employeeIds.length > 0
        ? BankAccount.find({
            employee: { $in: employeeIds },
          }).lean()
        : Promise.resolve([]),
    ]);

    // Keep the latest salary revision effective today
    // for each employee.
    const salaryByEmployee = new Map<string, DataRecord>();

    for (const record of salaryRecords) {
      const key = String(record.employee);

      if (!salaryByEmployee.has(key)) {
        salaryByEmployee.set(
          key,
          record as unknown as DataRecord
        );
      }
    }

    const bankByEmployee = new Map<string, DataRecord>();

    for (const record of bankRecords) {
      bankByEmployee.set(
        String(record.employee),
        record as unknown as DataRecord
      );
    }

    const rows = employees.map((employee) => {
      const employeeId = String(employee._id);

      return makeEmployeeRow(
        employee,
        salaryByEmployee.get(employeeId),
        bankByEmployee.get(employeeId),
        includeSalary,
        includeBank
      );
    });

    return NextResponse.json({
      success: true,
      totalEmployees: rows.length,
      headers: EMPLOYEE_WORKBOOK_HEADERS,
      rows,
      includedSalary: includeSalary,
      includedBank: includeBank,
    });
  } catch (error) {
    console.error("Employee master workbook export failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to export employee data. Please try again.",
      },
      { status: 500 }
    );
  }
}
