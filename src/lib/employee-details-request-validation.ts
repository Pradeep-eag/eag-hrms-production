
import { validateEmployeeInput } from "@/lib/validation";

export type EmployeeDetailsRequestChanges = Record<string, unknown>;

export type EmployeeDetailsRequestValidationResult = {
  requestedChanges: EmployeeDetailsRequestChanges;
  errors: Record<string, string>;
};

const EDITABLE_WORKBOOK_KEYS = new Set([
  "firstName",
  "lastName",
  "dob",
  "gender",
  "personalEmailID",
  "presentPermanentAddress",
  "doorNoFloor",
  "mainCross",
  "localityLandmark",
  "city",
  "pinCode",
  "state",
  "permanentAddress",
  "doorNoFloor_2",
  "mainCross_2",
  "localityLandmark_2",
  "city_2",
  "pinCode_2",
  "state_2",
  "employeeMobileNo",
  "emergencyContactNumber1FamilyMember",
  "nameOfPerson",
]);

const ADDRESS_FIELDS = [
  {
    workbookKey: "doorNoFloor",
    employeePath: "presentAddressDetails.doorNoFloor",
    label: "Present address door number/floor",
    maxLength: 100,
  },
  {
    workbookKey: "mainCross",
    employeePath: "presentAddressDetails.mainCross",
    label: "Present address main road/cross",
    maxLength: 150,
  },
  {
    workbookKey: "localityLandmark",
    employeePath: "presentAddressDetails.localityLandmark",
    label: "Present address locality/landmark",
    maxLength: 150,
  },
  {
    workbookKey: "city",
    employeePath: "presentAddressDetails.city",
    label: "Present address city",
    maxLength: 100,
  },
  {
    workbookKey: "pinCode",
    employeePath: "presentAddressDetails.pinCode",
    label: "Present address PIN code",
    maxLength: 10,
    isPinCode: true,
  },
  {
    workbookKey: "state",
    employeePath: "presentAddressDetails.state",
    label: "Present address state",
    maxLength: 100,
  },
  {
    workbookKey: "doorNoFloor_2",
    employeePath: "permanentAddressDetails.doorNoFloor",
    label: "Permanent address door number/floor",
    maxLength: 100,
  },
  {
    workbookKey: "mainCross_2",
    employeePath: "permanentAddressDetails.mainCross",
    label: "Permanent address main road/cross",
    maxLength: 150,
  },
  {
    workbookKey: "localityLandmark_2",
    employeePath: "permanentAddressDetails.localityLandmark",
    label: "Permanent address locality/landmark",
    maxLength: 150,
  },
  {
    workbookKey: "city_2",
    employeePath: "permanentAddressDetails.city",
    label: "Permanent address city",
    maxLength: 100,
  },
  {
    workbookKey: "pinCode_2",
    employeePath: "permanentAddressDetails.pinCode",
    label: "Permanent address PIN code",
    maxLength: 10,
    isPinCode: true,
  },
  {
    workbookKey: "state_2",
    employeePath: "permanentAddressDetails.state",
    label: "Permanent address state",
    maxLength: 100,
  },
] as const;

function readCell(
  row: Record<string, string>,
  key: string
): string | undefined {
  const value = row[key];

  if (value === undefined || value === null) {
    return undefined;
  }

  const normalized = String(value).trim();
  return normalized.length ? normalized : undefined;
}

function setNestedValue(
  target: Record<string, unknown>,
  path: string,
  value: unknown
): void {
  const parts = path.split(".");
  let current = target;

  for (const part of parts.slice(0, -1)) {
    const existing = current[part];

    if (
      typeof existing !== "object" ||
      existing === null ||
      Array.isArray(existing)
    ) {
      current[part] = {};
    }

    current = current[part] as Record<string, unknown>;
  }

  current[parts[parts.length - 1]] = value;
}

export function validateEmployeeDetailsWorkbookRow(
  row: Record<string, string>
): EmployeeDetailsRequestValidationResult {
  const errors: Record<string, string> = {};
  const requestedChanges: EmployeeDetailsRequestChanges = {};

  // Only explicitly supported employee-editable columns are processed.
  // Other populated workbook columns are ignored. In particular, employee
  // identity, salary, bank, government ID, and HR-controlled fields are
  // never mapped into requestedChanges.
  const employeeInput: Record<string, unknown> = {};

  const simpleMappings = [
    ["firstName", "firstName"],
    ["lastName", "lastName"],
    ["dob", "dateOfBirth"],
    ["gender", "gender"],
    ["personalEmailID", "personalEmail"],
    ["employeeMobileNo", "phoneNumber"],
    ["presentPermanentAddress", "presentAddress"],
    ["permanentAddress", "permanentAddress"],
    ["emergencyContactNumber1FamilyMember", "emergencyContact.phoneNumber"],
    ["nameOfPerson", "emergencyContact.contactName"],
  ] as const;

  for (const [workbookKey, employeePath] of simpleMappings) {
    if (!EDITABLE_WORKBOOK_KEYS.has(workbookKey)) {
      continue;
    }

    const value = readCell(row, workbookKey);

    // Blank cells mean unchanged, not cleared.
    if (value === undefined) {
      continue;
    }

    if (employeePath.includes(".")) {
      setNestedValue(employeeInput, employeePath, value);
    } else {
      employeeInput[employeePath] = value;
    }
  }

  // Reuse existing employee validation rules.
  const validation = validateEmployeeInput(employeeInput, {
    partial: true,
  });

  for (const [field, message] of Object.entries(validation.errors)) {
    errors[field] = message;
  }

  if (Object.keys(validation.data).length) {
    Object.assign(requestedChanges, validation.data);
  }

  // Validate structured address components individually.
  for (const field of ADDRESS_FIELDS) {
    const value = readCell(row, field.workbookKey);

    if (value === undefined) {
      continue;
    }

    if (value.length > field.maxLength) {
      errors[field.workbookKey] =
        `${field.label} must be ${field.maxLength} characters or less.`;
      continue;
    }

    if ("isPinCode" in field && !/^[1-9][0-9]{5}$/.test(value)) {
      errors[field.workbookKey] =
        `${field.label} must be a valid 6-digit Indian PIN code.`;
      continue;
    }

    setNestedValue(requestedChanges, field.employeePath, value);
  }

  // The employee must submit at least one supported change.
  if (
    Object.keys(requestedChanges).length === 0 &&
    Object.keys(errors).length === 0
  ) {
    errors.body =
      "No employee-editable information was entered in the workbook.";
  }

  return {
    requestedChanges: Object.keys(errors).length ? {} : requestedChanges,
    errors,
  };
}
