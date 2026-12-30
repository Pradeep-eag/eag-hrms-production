import { NextResponse } from "next/server";
import mongoose, { type ClientSession } from "mongoose";

import { connectDB } from "@/lib/db";
import { authorize, type SessionUser } from "@/lib/session";
import { escapeRegex, isDuplicateKeyError, readJson } from "@/lib/api";
import {
  parseEmployeeMasterSheet,
  parseEmployeeReferenceCell,
  type EmployeeMasterImportRow,
} from "@/lib/employee-master-import";
import {
  validateEmployeeMasterRows,
  type EmployeeMasterValidationIssue,
} from "@/lib/employee-master-validation";
import {
  validateEmployeeInput,
  toMongoUpdate,
} from "@/lib/validation";
import { planLoginEmail, applyLoginEmail } from "@/lib/login-email";
import { buildEmployeeMasterSalary } from "@/lib/employee-master-salary";
import { canEditSalary } from "@/lib/payroll-access";
import { validateBank, type BankInput } from "@/lib/bank";
import { handleReportingManagerChange } from "@/lib/manager-change";
import { saveBank } from "@/lib/bank-store";

import Employee from "@/models/Employee";
import Designation from "@/models/Designation";
import SalaryStructure from "@/models/SalaryStructure";
import BankAccount from "@/models/BankAccount";

// A full Employee document, as returned by Employee.find()
type EmployeeDoc = InstanceType<typeof Employee>;

type RequestBody = {
  sheetRows: unknown[][];
  apply?: boolean;
};

type SalaryRevisionData = Extract<
  ReturnType<typeof buildEmployeeMasterSalary>,
  { data: unknown }
>["data"];
type PlannedRow = {
  rowNumber: number;
  employeeId: string;
  employeeMongoId: string;
  update: Record<string, unknown>;
  changes: Record<string, unknown>;
  loginMove: { loginId: string; email: string } | null;
  salaryRevision: SalaryRevisionData | null;
  bankUpdate: BankInput | null;
  previousEmail?: string;
  previousManager?: string; // reporting manager before this update ("" for none)
};

type RowResult = {
  rowNumber: number;
  employeeId: string;
  status: "ready" | "updated" | "error" | "unchanged";
  changes?: Record<string, unknown>;
  errors?: string[];
};

type AddressDetails = {
  doorNoFloor?: string;
  mainCross?: string;
  localityLandmark?: string;
  city?: string;
  pinCode?: string;
  state?: string;
};

const SUPPORTED_FIELDS = new Set<string>([
  "employeeID",
  "firstName",
  "lastName",
  "dob",
  "eagDOJ",
  "employmentType",
  "gender",
  "currentDesignation",
  "reportingManagerID",
  "reportingManagerName",
  "teamLead",
  "teamManager",
  "location",
  "locationCity",
  "eagEmailID",
  "personalEmailID",
  "employeeMobileNo",

  // Monthly salary revision fields
  "monthlyBasic",
  "monthlyHRA",
  "monthlyStatutoryBonusIfApplicable",
  "monthlyConveyance",
  "monthlyMedical",
  "monthlyLunch",
  "monthlyTelephoneInternet",
  "monthlyEmployeeContributionOfPF",
  "monthlyESI",
  "monthlySpecialProjectBenefits",
  "monthlyProfessionalTax",
  "monthlyOthers",
  "salaryEffectiveDateFYPresent",

  // Present address
  "presentPermanentAddress",
  "doorNoFloor",
  "mainCross",
  "localityLandmark",
  "city",
  "pinCode",
  "state",

  // Permanent address
  "permanentAddress",
  "doorNoFloor_2",
  "mainCross_2",
  "localityLandmark_2",
  "city_2",
  "pinCode_2",
  "state_2",
  "bankName",
  "aC",
  "ifscTransferCode",
]);

const PRESENT_ADDRESS_COMPONENTS = [
  { workbookKey: "doorNoFloor", modelKey: "doorNoFloor" },
  { workbookKey: "mainCross", modelKey: "mainCross" },
  { workbookKey: "localityLandmark", modelKey: "localityLandmark" },
  { workbookKey: "city", modelKey: "city" },
  { workbookKey: "pinCode", modelKey: "pinCode" },
  { workbookKey: "state", modelKey: "state" },
] as const;

const PERMANENT_ADDRESS_COMPONENTS = [
  { workbookKey: "doorNoFloor_2", modelKey: "doorNoFloor" },
  { workbookKey: "mainCross_2", modelKey: "mainCross" },
  { workbookKey: "localityLandmark_2", modelKey: "localityLandmark" },
  { workbookKey: "city_2", modelKey: "city" },
  { workbookKey: "pinCode_2", modelKey: "pinCode" },
  { workbookKey: "state_2", modelKey: "state" },
] as const;

function normalized(value: unknown): string {
  return String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

function addIssue(
  issues: EmployeeMasterValidationIssue[],
  row: EmployeeMasterImportRow,
  field: string,
  message: string
) {
  issues.push({
    rowNumber: row.rowNumber,
    field,
    message,
  });
}

function mapEmploymentType(value: string): string | null {
  const input = normalized(value);

  if (input === "permanent") return "Full Time";
  if (input === "contract" || input === "sub-contract") return "Contract";
  if (input === "intern") return "Intern";

  return null;
}

function mapGender(value: string): string | null {
  const input = normalized(value);

  if (input === "male") return "Male";
  if (input === "female") return "Female";
  if (input === "other") return "Other";

  return null;
}

function validIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function employeeName(employee: {
  firstName?: string;
  lastName?: string;
}): string {
  return `${employee.firstName ?? ""} ${employee.lastName ?? ""}`.trim();
}

function buildWorkLocation(
  row: EmployeeMasterImportRow
): string | undefined {
  const parts = [
    row.data.location?.trim(),
    row.data.locationCity?.trim(),
  ].filter((value): value is string => Boolean(value));

  if (!parts.length) return undefined;

  return [...new Set(parts)].join(", ");
}

function existingAddressDetails(value: unknown): AddressDetails {
  if (!value || typeof value !== "object") return {};

  const subdocument = value as {
    toObject?: () => Record<string, unknown>;
  };

  const details =
    typeof subdocument.toObject === "function"
      ? subdocument.toObject()
      : (value as Record<string, unknown>);

  return {
    doorNoFloor: String(details.doorNoFloor ?? "").trim() || undefined,
    mainCross: String(details.mainCross ?? "").trim() || undefined,
    localityLandmark:
      String(details.localityLandmark ?? "").trim() || undefined,
    city: String(details.city ?? "").trim() || undefined,
    pinCode: String(details.pinCode ?? "").trim() || undefined,
    state: String(details.state ?? "").trim() || undefined,
  };
}

function buildAddressUpdates(
  row: EmployeeMasterImportRow,
  employee: EmployeeDoc,
  issues: EmployeeMasterValidationIssue[]
): {
  set: Record<string, unknown>;
  changes: Record<string, unknown>;
} {
  const set: Record<string, unknown> = {};
  const changes: Record<string, unknown> = {};

  function processAddress(
    baseWorkbookKey: "presentPermanentAddress" | "permanentAddress",
    baseModelField: "presentAddress" | "permanentAddress",
    detailsModelField:
      | "presentAddressDetails"
      | "permanentAddressDetails",
    components:
      | typeof PRESENT_ADDRESS_COMPONENTS
      | typeof PERMANENT_ADDRESS_COMPONENTS
  ) {
    const baseValue = row.data[baseWorkbookKey];

    if (baseValue !== undefined) {
      set[baseModelField] = baseValue.trim();
      changes[baseModelField] = baseValue.trim();
    }

    const suppliedComponents = components.filter(
      (component) => row.data[component.workbookKey] !== undefined
    );

    if (suppliedComponents.length === 0) return;

    const oldDetails = existingAddressDetails(
      employee[detailsModelField]
    );

    const hasStructuredDetails = Object.values(oldDetails).some(
      (value) => Boolean(value?.trim())
    );

    const existingBaseAddress = String(
      employee[baseModelField] ?? ""
    ).trim();

    const legacyAddress = String(employee.address ?? "").trim();

    const hasLegacyAddress =
      Boolean(existingBaseAddress) || Boolean(legacyAddress);

    const allComponentsSupplied =
      suppliedComponents.length === components.length;

    if (
      hasLegacyAddress &&
      !hasStructuredDetails &&
      !allComponentsSupplied
    ) {
      addIssue(
        issues,
        row,
        baseWorkbookKey,
        `This employee has an existing address without structured address components. Supply all six ${baseModelField === "presentAddress" ? "present" : "permanent"} address components to update it safely.`
      );

      return;
    }

    const mergedDetails: AddressDetails = { ...oldDetails };

    for (const component of suppliedComponents) {
      const value = row.data[component.workbookKey]?.trim();

      if (value !== undefined) {
        mergedDetails[component.modelKey] = value;
      }
    }

    set[detailsModelField] = mergedDetails;
    changes[detailsModelField] = mergedDetails;
  }

  processAddress(
    "presentPermanentAddress",
    "presentAddress",
    "presentAddressDetails",
    PRESENT_ADDRESS_COMPONENTS
  );

  processAddress(
    "permanentAddress",
    "permanentAddress",
    "permanentAddressDetails",
    PERMANENT_ADDRESS_COMPONENTS
  );

  return { set, changes };
}

function collectReferencedEmployeeIds(
  rows: EmployeeMasterImportRow[]
): string[] {
  const ids = new Set<string>();

  for (const row of rows) {
    if (row.employeeId.trim()) ids.add(row.employeeId.trim());

    const managerId = row.data.reportingManagerID?.trim();
    if (managerId) ids.add(managerId);

    for (const key of ["teamLead", "teamManager"] as const) {
      const value = row.data[key];
      if (!value) continue;

      try {
        const reference = parseEmployeeReferenceCell(value);
        if (reference) ids.add(reference.employeeId);
      } catch {
        // The validation helper reports malformed references.
      }
    }
  }

  return [...ids];
}

async function findEmployeesByWorkbookIds(
  ids: string[],
  session?: ClientSession
) {
  if (!ids.length) return new Map<string, EmployeeDoc>();

  const conditions = ids.map((id) => ({
    employeeId: {
      $regex: `^${escapeRegex(id)}$`,
      $options: "i",
    },
  }));

  const query = Employee.find({ $or: conditions });

  if (session) {
    query.session(session);
  }

  const employees = await query;

  return new Map(
    employees.map((employee) => [
      normalized(employee.employeeId),
      employee,
    ])
  );
}

function resolveReference(
  row: EmployeeMasterImportRow,
  field: "teamLead" | "teamManager",
  employees: Map<string, EmployeeDoc>,
  issues: EmployeeMasterValidationIssue[]
): string | undefined {
  const value = row.data[field];
  if (!value) return undefined;

  try {
    const reference = parseEmployeeReferenceCell(value);
    if (!reference) return undefined;

    const employee = employees.get(normalized(reference.employeeId));

    if (!employee) {
      addIssue(
        issues,
        row,
        field,
        `Employee ID "${reference.employeeId}" was not found.`
      );
      return undefined;
    }

    if (
      normalized(employeeName(employee)) !==
      normalized(reference.employeeName)
    ) {
      addIssue(
        issues,
        row,
        field,
        `The name supplied for "${reference.employeeId}" does not match the employee record.`
      );
      return undefined;
    }

    return String(employee._id);
  } catch (error) {
    addIssue(
      issues,
      row,
      field,
      error instanceof Error ? error.message : "Invalid employee reference."
    );
    return undefined;
  }
}

async function buildPlans(
  actor: SessionUser,
  rows: EmployeeMasterImportRow[],
  session?: ClientSession
): Promise<{
  plans: PlannedRow[];
  issues: EmployeeMasterValidationIssue[];
  results: RowResult[];
}> {
  const issues = validateEmployeeMasterRows(rows);
  const ids = collectReferencedEmployeeIds(rows);
  const employees = await findEmployeesByWorkbookIds(ids, session);

  const plans: PlannedRow[] = [];
  const results: RowResult[] = [];

  for (const row of rows) {
    // Reject populated fields that this version does not safely map.
    for (const key of Object.keys(row.data)) {
      if (!SUPPORTED_FIELDS.has(key)) {
        addIssue(
          issues,
          row,
          key,
          "This populated workbook column is not supported by the current Employee Master import."
        );
      }
    }

    const employee = employees.get(normalized(row.employeeId));

    if (!employee) {
      addIssue(
        issues,
        row,
        "Employee ID",
        `Existing employee "${row.employeeId}" was not found. This import cannot create employees.`
      );
    }

    if (
      employee &&
      normalized(row.data.reportingManagerID ?? "") ===
        normalized(employee.employeeId)
    ) {
      addIssue(
        issues,
        row,
        "reportingManagerID",
        "An employee cannot be their own reporting manager."
      );
    }

    const input: Record<string, unknown> = {};

    if (row.data.firstName !== undefined) {
      input.firstName = row.data.firstName;
    }

    if (row.data.lastName !== undefined) {
      input.lastName = row.data.lastName;
    }

    if (row.data.dob !== undefined) {
      if (!validIsoDate(row.data.dob)) {
        addIssue(issues, row, "dob", "Enter DOB as a valid YYYY-MM-DD date.");
      } else {
        input.dateOfBirth = row.data.dob;
      }
    }

    if (row.data.eagDOJ !== undefined) {
      if (!validIsoDate(row.data.eagDOJ)) {
        addIssue(
          issues,
          row,
          "eagDOJ",
          "Enter EAG DOJ as a valid YYYY-MM-DD date."
        );
      } else {
        input.dateOfJoining = row.data.eagDOJ;
      }
    }

    if (row.data.gender !== undefined) {
      const gender = mapGender(row.data.gender);

      if (!gender) {
        addIssue(
          issues,
          row,
          "gender",
          'Gender must be "Male", "Female", or "Other".'
        );
      } else {
        input.gender = gender;
      }
    }

    if (row.data.employmentType !== undefined) {
      const employmentType = mapEmploymentType(row.data.employmentType);

      if (!employmentType) {
        addIssue(
          issues,
          row,
          "employmentType",
          "Employment Type must be Permanent, Contract, Sub-Contract, or Intern."
        );
      } else {
        input.employmentType = employmentType;
      }
    }

    if (row.data.eagEmailID !== undefined) {
      input.email = row.data.eagEmailID;
    }

    if (row.data.personalEmailID !== undefined) {
      input.personalEmail = row.data.personalEmailID;
    }

    if (row.data.employeeMobileNo !== undefined) {
      input.phoneNumber = row.data.employeeMobileNo;
    }

    const location = buildWorkLocation(row);
    if (location !== undefined) {
      input.workLocation = location;
    }

    if (row.data.currentDesignation !== undefined) {
      const designationName = row.data.currentDesignation.trim();

      const designationQuery = Designation.findOne({
  name: {
    $regex: `^${escapeRegex(designationName)}$`,
    $options: "i",
  },
  isActive: true,
});

if (session) {
  designationQuery.session(session);
}

const designation = await designationQuery;

      if (!designation) {
        addIssue(
          issues,
          row,
          "currentDesignation",
          `Active designation "${designationName}" was not found.`
        );
      } else {
        input.designation = String(designation._id);
      }
    }

    if (row.data.reportingManagerID !== undefined) {
      const managerId = row.data.reportingManagerID.trim();
      const manager = employees.get(normalized(managerId));

      if (!manager) {
        addIssue(
          issues,
          row,
          "reportingManagerID",
          `Reporting Manager ID "${managerId}" was not found.`
        );
      } else {
        const suppliedName = row.data.reportingManagerName?.trim();

        if (
          suppliedName &&
          normalized(employeeName(manager)) !== normalized(suppliedName)
        ) {
          addIssue(
            issues,
            row,
            "reportingManagerName",
            "The reporting manager name does not match the supplied Employee ID."
          );
        }

        input.reportingManager = String(manager._id);
      }
    } else if (row.data.reportingManagerName !== undefined) {
      addIssue(
        issues,
        row,
        "reportingManagerName",
        "Reporting Manager ID is required when a Reporting Manager Name is supplied."
      );
    }

    const teamLeadId = resolveReference(
      row,
      "teamLead",
      employees,
      issues
    );

    const teamManagerId = resolveReference(
      row,
      "teamManager",
      employees,
      issues
    );

    const validation = validateEmployeeInput(input, { partial: true });

    for (const [field, message] of Object.entries(validation.errors)) {
      addIssue(issues, row, field, message);
    }

    if (!employee) continue;

    const update = toMongoUpdate(
      validation.data as Record<string, unknown>
    );

    const set = (update.$set ?? {}) as Record<string, unknown>;

    if (teamLeadId) {
      set.teamLead = new mongoose.Types.ObjectId(teamLeadId);
    }

    if (teamManagerId) {
      set.teamManager = new mongoose.Types.ObjectId(teamManagerId);
    }

    const addressUpdates = buildAddressUpdates(row, employee, issues);

    Object.assign(set, addressUpdates.set);

    if (Object.keys(set).length) {
      update.$set = set;
    }

    const changes: Record<string, unknown> = {
      ...validation.data,
      ...(teamLeadId ? { teamLead: teamLeadId } : {}),
      ...(teamManagerId ? { teamManager: teamManagerId } : {}),
      ...addressUpdates.changes,
    };

    let loginMove: PlannedRow["loginMove"] = null;
    let previousEmail: string | undefined;

    if (typeof validation.data.email === "string") {
      const newEmail = validation.data.email.toLowerCase();

      const duplicateEmployeeQuery = Employee.exists({
  email: {
    $regex: `^${escapeRegex(newEmail)}$`,
    $options: "i",
  },
  _id: { $ne: employee._id },
});

if (session) {
  duplicateEmployeeQuery.session(session);
}

const duplicateEmployee = await duplicateEmployeeQuery;

      if (duplicateEmployee) {
        addIssue(
          issues,
          row,
          "eagEmailID",
          "Another employee record already uses this official email."
        );
      } else {
        const loginPlan = await planLoginEmail(
          actor,
          employee.employeeId,
          newEmail,
          session
        );

        if (loginPlan.error) {
          addIssue(issues, row, "eagEmailID", loginPlan.error);
        } else {
          loginMove = loginPlan.move;
          previousEmail = employee.email;
        }
      }
    }

    let salaryRevision: PlannedRow["salaryRevision"] = null;

    const hasSalaryInput = [
      "monthlyBasic",
      "monthlyHRA",
      "monthlyStatutoryBonusIfApplicable",
      "monthlyConveyance",
      "monthlyMedical",
      "monthlyLunch",
      "monthlyTelephoneInternet",
      "monthlyEmployeeContributionOfPF",
      "monthlyESI",
      "monthlySpecialProjectBenefits",
      "monthlyProfessionalTax",
      "monthlyOthers",
      "salaryEffectiveDateFYPresent",
    ].some((key) => {
      const value = row.data[key as keyof typeof row.data];
      return typeof value === "string" && value.trim() !== "";
    });

    if (hasSalaryInput) {
      if (!canEditSalary(actor, String(employee._id))) {
        addIssue(
          issues,
          row,
          "Salary",
          "You need payroll.manage permission and must not be changing your own salary."
        );
      } else if (employee.employmentStatus === "Exited") {
        addIssue(
          issues,
          row,
          "Salary",
          "A salary revision cannot be imported for an employee who has exited."
        );
      } else {
        const salaryQuery = SalaryStructure.findOne({
          employee: employee._id,
        }).sort({ effectiveFrom: -1 });

        if (session) {
          salaryQuery.session(session);
        }

        const currentSalary = await salaryQuery.lean();

        const salaryResult = buildEmployeeMasterSalary(
          row.data,
          currentSalary
            ? {
                basic: currentSalary.basic,
                allowances: currentSalary.allowances,
                deductions: currentSalary.deductions,
                paymentMode: currentSalary.paymentMode,
                bankName: currentSalary.bankName,
                accountNumber: currentSalary.accountNumber,
                ifsc: currentSalary.ifsc,
              }
            : null
        );

        if (salaryResult && "error" in salaryResult) {
          addIssue(issues, row, "Salary", salaryResult.error);
        } else if (salaryResult && "data" in salaryResult) {
          let joiningDate: string | null = null;

          if (typeof input.dateOfJoining === "string") {
            joiningDate = input.dateOfJoining;
          } else if (employee.dateOfJoining instanceof Date) {
            joiningDate = employee.dateOfJoining.toISOString().slice(0, 10);
          } else if (employee.dateOfJoining) {
            const parsedJoiningDate = new Date(
              String(employee.dateOfJoining)
            );

            if (!Number.isNaN(parsedJoiningDate.getTime())) {
              joiningDate = parsedJoiningDate.toISOString().slice(0, 10);
            }
          }

          if (!joiningDate) {
            addIssue(
              issues,
              row,
              "Salary",
              "Add a valid date of joining before importing a salary revision."
            );
          } else if (
            salaryResult.data.effectiveFrom < joiningDate
          ) {
            addIssue(
              issues,
              row,
              "salaryEffectiveDateFYPresent",
              "The salary effective date cannot be earlier than the employee's date of joining."
            );
          } else {
            const duplicateSalaryQuery = SalaryStructure.exists({
              employee: employee._id,
              effectiveFrom: salaryResult.data.effectiveFrom,
            });

            if (session) {
              duplicateSalaryQuery.session(session);
            }

            const duplicateSalary = await duplicateSalaryQuery;

            if (duplicateSalary) {
              addIssue(
                issues,
                row,
                "salaryEffectiveDateFYPresent",
                "A salary revision already exists for this employee on this effective date."
              );
            } else {
              salaryRevision = salaryResult.data;

              changes.salaryRevision = {
                effectiveFrom: salaryResult.data.effectiveFrom,
                basic: salaryResult.data.basic,
                allowances: salaryResult.data.allowances,
                deductions: salaryResult.data.deductions,
              };
            }
          }
        }
      }
    }
    let bankUpdate: PlannedRow["bankUpdate"] = null;

    const bankValue = (key: string): string => {
      const value = row.data[key as keyof typeof row.data];
      return typeof value === "string" ? value.trim() : "";
    };

    const hasBankInput = [
      "bankName",
      "aC",
      "ifscTransferCode",
    ].some((key) => bankValue(key) !== "");

    if (hasBankInput) {
      if (!actor.permissions.includes("bank.manage")) {
        addIssue(
          issues,
          row,
          "Bank details",
          "You need bank.manage permission to import bank details."
        );
      } else if (
        actor.employeeId &&
        actor.employeeId === String(employee._id)
      ) {
        addIssue(
          issues,
          row,
          "Bank details",
          "You cannot change your own bank details through this import."
        );
      } else {
        const bankQuery = BankAccount.findOne({
          employee: employee._id,
        });

        if (session) {
          bankQuery.session(session);
        }

        const currentBank = await bankQuery.lean();

        if (!currentBank) {
          addIssue(
            issues,
            row,
            "Bank details",
            "This employee does not have an existing bank account. Create the bank record through the bank management process before importing changes."
          );
        } else {
          const bankResult = validateBank({
            accountHolderName: currentBank.accountHolderName,
            bankName: bankValue("bankName") || currentBank.bankName,
            accountNumber: bankValue("aC") || currentBank.accountNumber,
            ifsc: bankValue("ifscTransferCode") || currentBank.ifsc,
            branch: currentBank.branch ?? "",
            accountType: currentBank.accountType,
          });

          if (!bankResult.data) {
            addIssue(
              issues,
              row,
              "Bank details",
              bankResult.error || "The supplied bank details are invalid."
            );
          } else {
            const bankData = bankResult.data;
            const bankChanged =
              bankData.accountHolderName !== currentBank.accountHolderName ||
              bankData.bankName !== currentBank.bankName ||
              bankData.accountNumber !== currentBank.accountNumber ||
              bankData.ifsc !== currentBank.ifsc ||
              bankData.branch !== (currentBank.branch ?? "") ||
              bankData.accountType !== currentBank.accountType;

            if (bankChanged) {
              bankUpdate = bankData;
              changes.bankDetails =
                "Bank details will be updated securely.";
            }
          }
        }
      }
    }
    plans.push({
      rowNumber: row.rowNumber,
      employeeId: row.employeeId,
      employeeMongoId: String(employee._id),
      update,
      changes,
      loginMove,
      salaryRevision,
      bankUpdate,
      previousEmail,
      previousManager: employee.reportingManager ? String(employee.reportingManager) : "",
    });

    results.push({
      rowNumber: row.rowNumber,
      employeeId: row.employeeId,
      status: Object.keys(update).length || salaryRevision || bankUpdate ? "ready" : "unchanged",
      changes,
    });
  }

  return { plans, issues, results };
}

export async function POST(request: Request) {
  const auth = await authorize(["employee.update"]);

  if (!auth.ok) return auth.response;

  if (!auth.user.permissions.includes("employee.read.all")) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to access all employee records.",
      },
      { status: 403 }
    );
  }

  const body = (await readJson(request)) as RequestBody | null;

  if (
    !body ||
    !Array.isArray(body.sheetRows) ||
    typeof body.apply !== "boolean"
  ) {
    return NextResponse.json(
      {
        success: false,
        message: 'Send "sheetRows" and an "apply" boolean.',
      },
      { status: 400 }
    );
  }

  let rows: EmployeeMasterImportRow[];

  try {
    rows = parseEmployeeMasterSheet(body.sheetRows);
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error ? error.message : "Invalid workbook.",
      },
      { status: 400 }
    );
  }

  await connectDB();

  const { plans, issues, results } = await buildPlans(auth.user, rows);

  if (issues.length > 0) {
    return NextResponse.json(
      {
        success: false,
        applied: false,
        message:
          "The workbook contains validation errors. Correct them before applying.",
        totalRows: rows.length,
        validRows:
          rows.length -
          new Set(issues.map((issue) => issue.rowNumber)).size,
        issues,
        rows: results.map((result) => ({
          ...result,
          status: issues.some(
            (issue) => issue.rowNumber === result.rowNumber
          )
            ? "error"
            : result.status,
          errors: issues
            .filter((issue) => issue.rowNumber === result.rowNumber)
            .map((issue) => `${issue.field}: ${issue.message}`),
        })),
      },
      { status: 422 }
    );
  }

  if (!body.apply) {
    return NextResponse.json({
      success: true,
      applied: false,
      message:
        "Validation completed. Review the preview and confirm to apply these updates.",
      totalRows: rows.length,
      readyRows: plans.length,
      rows: results,
    });
  }

  
  let appliedRows: RowResult[] = [];
  // Reporting manager changes saved by this import, handled once it is committed
  let managerMoves: { employeeId: string; previous: string; next: string }[] = [];
 const applyValidation: {
  value: Awaited<ReturnType<typeof buildPlans>> | null;
} = {
  value: null,
};

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      // Revalidate against the latest database state inside the transaction.
      const freshPlan = await buildPlans(auth.user, rows, session);

      if (freshPlan.issues.length > 0) {
        applyValidation.value = freshPlan;
        throw new Error("WORKBOOK_VALIDATION_FAILED");
      }

      const transactionResults: RowResult[] = [];
      const moves: typeof managerMoves = [];

      for (const plan of freshPlan.plans) {
        if (Object.keys(plan.update).length > 0) {
          const result = await Employee.updateOne(
            { _id: plan.employeeMongoId },
            plan.update,
            { session }
          );

          if (result.matchedCount !== 1) {
            throw new Error(
              `Employee ${plan.employeeId} was not found during update.`
            );
          }
        }

        if (plan.salaryRevision) {
          await SalaryStructure.create(
            [
              {
                ...plan.salaryRevision,
                employee: new mongoose.Types.ObjectId(
                  plan.employeeMongoId
                ),
                createdBy: new mongoose.Types.ObjectId(auth.user.id),
              },
            ],
            { session }
          );
        }
        if (plan.bankUpdate) {
          await saveBank(
            auth.user,
            plan.employeeMongoId,
            plan.bankUpdate,
            session,
            { requireExisting: true }
          );
        }
        if (plan.loginMove) {
          await applyLoginEmail(plan.loginMove, session);
        }

        const setPart = plan.update.$set as Record<string, unknown> | undefined;
        const unsetPart = plan.update.$unset as Record<string, unknown> | undefined;
        if (setPart?.reportingManager !== undefined || unsetPart?.reportingManager !== undefined) {
          moves.push({
            employeeId: plan.employeeMongoId,
            previous: plan.previousManager ?? "",
            next: setPart?.reportingManager ? String(setPart.reportingManager) : "",
          });
        }

        transactionResults.push({
          rowNumber: plan.rowNumber,
          employeeId: plan.employeeId,
          status:
            Object.keys(plan.update).length ||
            plan.salaryRevision ||
            plan.bankUpdate ||
            plan.loginMove
              ? "updated"
              : "unchanged",
          changes: plan.changes,
        });
      }

      // Assign results only after all operations in the callback succeed.
      appliedRows = transactionResults;
      managerMoves = moves;
    });

    // The workbook is saved. Open requests follow each new reporting manager.
    for (const move of managerMoves) {
      try {
        await handleReportingManagerChange(move.employeeId, move.previous || null, move.next || null);
      } catch (error) {
        console.error("Reporting manager change follow-up error:", error);
      }
    }

    return NextResponse.json({
      success: true,
      applied: true,
      message: "Employee Master Workbook updates completed successfully.",
      totalRows: appliedRows.length,
      updatedRows: appliedRows.filter(
        (row) => row.status === "updated"
      ).length,
      unchangedRows: appliedRows.filter(
        (row) => row.status === "unchanged"
      ).length,
      failedRows: 0,
      rows: appliedRows,
    });
  } catch (error) {
    // Validation errors discovered during the transaction abort all changes.
    if (applyValidation.value) {
  const { issues, results } = applyValidation.value;

      return NextResponse.json(
        {
          success: false,
          applied: false,
          message:
            "The employee records changed after preview. Review the updated validation results before applying again.",
          totalRows: rows.length,
          validRows:
            rows.length -
            new Set(issues.map((issue) => issue.rowNumber)).size,
          issues,
          rows: results.map((result) => ({
            ...result,
            status: issues.some(
              (issue) => issue.rowNumber === result.rowNumber
            )
              ? "error"
              : result.status,
            errors: issues
              .filter(
                (issue) => issue.rowNumber === result.rowNumber
              )
              .map(
                (issue) => `${issue.field}: ${issue.message}`
              ),
          })),
        },
        { status: 422 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        applied: false,
        message: isDuplicateKeyError(error)
          ? "A duplicate value conflicts with an existing record. No workbook changes were applied."
          : error instanceof Error
            ? `The workbook could not be applied. No workbook changes were committed. ${error.message}`
            : "The workbook could not be applied. No workbook changes were committed.",
      },
      { status: isDuplicateKeyError(error) ? 409 : 500 }
    );
  } finally {
    await session.endSession();
  }
}