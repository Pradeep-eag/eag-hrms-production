
import { isValidObjectId } from "@/lib/api";
import type { EmploymentStatus, EmploymentType, Gender } from "@/models/Employee";

export const GENDERS: readonly Gender[] = ["Male", "Female", "Other"];
export const EMPLOYMENT_TYPES: readonly EmploymentType[] = ["Full Time", "Part Time", "Intern", "Contract"];
export const EMPLOYMENT_STATUSES: readonly EmploymentStatus[] = ["Active", "On Notice Period", "Exited"];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// new Date() alone accepts junk like "1" (= year 2001), so require YYYY-MM-DD
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}/;

function parseDate(value: string): Date | null {
  if (!DATE_REGEX.test(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
const PHONE_REGEX = /^[0-9+\-\s()]{7,20}$/;

type Errors = Record<string, string>;

// `null` means "clear this field". `undefined` means "not sent, leave it alone".
type Value = string | Date | null | undefined;

function readString(source: Record<string, unknown>, key: string): string | undefined {
  const value = source[key];
  if (value === undefined) return undefined;
  if (value === null) return "";
  return typeof value === "string" ? value.trim() : String(value).trim();
}

export type EmployeeInput = {
  firstName?: string;
  lastName?: string;
  email?: string;
  phoneNumber?: string;
  personalEmail?: string | null;
  gender?: Gender | null;
  dateOfBirth?: Date | null;
  address?: string | null;
  presentAddress?: string | null;
  permanentAddress?: string | null;
  dateOfJoining?: Date;
  employmentType?: EmploymentType;
  employmentStatus?: EmploymentStatus;
  workLocation?: string | null;
  department?: string | null;
  designation?: string | null;
  reportingManager?: string | null;
  emergencyContact?: {
    contactName?: string | null;
    relationship?: string | null;
    phoneNumber?: string | null;
    alternatePhoneNumber?: string | null;
  };
};

// Validates employee data for create (`partial: false`) or update (`partial: true`).
// On update, fields that were not sent are left out of the result.
export function validateEmployeeInput(
  body: unknown,
  { partial }: { partial: boolean }
): { data: EmployeeInput; errors: Errors } {
  const errors: Errors = {};
  const data: Record<string, Value | object> = {};

  if (typeof body !== "object" || body === null) {
    return { data: {}, errors: { body: "Invalid request body" } };
  }

  const source = body as Record<string, unknown>;

  // Required text fields
  const required: [string, string, number][] = [
    ["firstName", "First name", 50],
    ["lastName", "Last name", 50],
  ];

  for (const [key, label, max] of required) {
    const value = readString(source, key);
    if (value === undefined && partial) continue;
    if (!value) errors[key] = `${label} is required`;
    else if (value.length > max) errors[key] = `${label} must be ${max} characters or less`;
    else data[key] = value;
  }

  // Official email
  const email = readString(source, "email");
  if (!(email === undefined && partial)) {
    if (!email) errors.email = "Official email is required";
    else if (!EMAIL_REGEX.test(email)) errors.email = "Enter a valid email address";
    else data.email = email.toLowerCase();
  }

  // Phone
  const phone = readString(source, "phoneNumber");
  if (!(phone === undefined && partial)) {
    if (!phone) errors.phoneNumber = "Phone number is required";
    else if (!PHONE_REGEX.test(phone)) errors.phoneNumber = "Enter a valid phone number";
    else data.phoneNumber = phone;
  }

  // Date of joining
  const joining = readString(source, "dateOfJoining");
  if (!(joining === undefined && partial)) {
    const date = joining ? parseDate(joining) : null;
    if (!date) {
      errors.dateOfJoining = joining ? "Enter a valid date" : "Date of joining is required";
    } else {
      data.dateOfJoining = date;
    }
  }

  // Employment type
  const employmentType = readString(source, "employmentType");
  if (!(employmentType === undefined && partial)) {
    if (!employmentType || !(EMPLOYMENT_TYPES as readonly string[]).includes(employmentType)) {
      errors.employmentType = "Select a valid employment type";
    } else {
      data.employmentType = employmentType;
    }
  }

  // Employment status (only accepted on update; new employees always start Active)
  if (partial) {
    const status = readString(source, "employmentStatus");
    if (status !== undefined) {
      if (!(EMPLOYMENT_STATUSES as readonly string[]).includes(status)) {
        errors.employmentStatus = "Select a valid employment status";
      } else {
        data.employmentStatus = status;
      }
    }
  }

  // Optional personal email
  const personalEmail = readString(source, "personalEmail");
  if (personalEmail !== undefined) {
    if (personalEmail && !EMAIL_REGEX.test(personalEmail)) {
      errors.personalEmail = "Enter a valid email address";
    } else {
      data.personalEmail = personalEmail ? personalEmail.toLowerCase() : null;
    }
  }

  // Optional gender
  const gender = readString(source, "gender");
  if (gender !== undefined) {
    if (gender && !(GENDERS as readonly string[]).includes(gender)) {
      errors.gender = "Select a valid gender";
    } else {
      data.gender = gender || null;
    }
  }

  // Optional date of birth (must be in the past)
  const dob = readString(source, "dateOfBirth");
  if (dob !== undefined) {
    if (!dob) {
      data.dateOfBirth = null;
    } else {
      const date = parseDate(dob);
      if (!date || date > new Date()) {
        errors.dateOfBirth = "Enter a valid date of birth";
      } else {
        data.dateOfBirth = date;
      }
    }
  }

  // Optional free text
  const optionalText: [string, number][] = [
    ["address", 300],
    ["presentAddress", 300],
    ["permanentAddress", 300],
    ["workLocation", 100],
  ];

  for (const [key, max] of optionalText) {
    const value = readString(source, key);
    if (value === undefined) continue;
    if (value.length > max) errors[key] = `Must be ${max} characters or less`;
    else data[key] = value || null;
  }

  // Optional references to other collections
  for (const key of ["department", "designation", "reportingManager"]) {
    const value = readString(source, key);
    if (value === undefined) continue;
    if (value && !isValidObjectId(value)) errors[key] = "Invalid selection";
    else data[key] = value || null;
  }

  // Emergency contact
  const contact = source.emergencyContact;
  if (contact !== undefined && contact !== null) {
    if (typeof contact !== "object") {
      errors.emergencyContact = "Invalid emergency contact";
    } else {
      const c = contact as Record<string, unknown>;
      const result: Record<string, string | null> = {};

      for (const key of ["contactName", "relationship"]) {
        const value = readString(c, key);
        if (value === undefined) continue;
        if (value.length > 100) errors[`emergencyContact.${key}`] = "Too long";
        else result[key] = value || null;
      }

      for (const key of ["phoneNumber", "alternatePhoneNumber"]) {
        const value = readString(c, key);
        if (value === undefined) continue;
        if (value && !PHONE_REGEX.test(value)) {
          errors[`emergencyContact.${key}`] = "Enter a valid phone number";
        } else {
          result[key] = value || null;
        }
      }

      data.emergencyContact = result;
    }
  }

  return { data: data as EmployeeInput, errors };
}

// Validates name/description for a department or designation.
export function validateOrgUnitInput(
  body: unknown,
  { partial }: { partial: boolean }
): {
  data: { name?: string; description?: string | null; isActive?: boolean };
  errors: Errors;
} {
  const errors: Errors = {};
  const data: { name?: string; description?: string | null; isActive?: boolean } = {};

  if (typeof body !== "object" || body === null) {
    return { data, errors: { body: "Invalid request body" } };
  }

  const source = body as Record<string, unknown>;

  const name = readString(source, "name");
  if (!(name === undefined && partial)) {
    if (!name) errors.name = "Name is required";
    else if (name.length > 80) errors.name = "Name must be 80 characters or less";
    else data.name = name;
  }

  const description = readString(source, "description");
  if (description !== undefined) {
    if (description.length > 300) errors.description = "Must be 300 characters or less";
    else data.description = description || null;
  }

  if (source.isActive !== undefined) {
    if (typeof source.isActive !== "boolean") errors.isActive = "Must be true or false";
    else data.isActive = source.isActive;
  }

  return { data, errors };
}

// Splits validated data into Mongo `$set` / `$unset` for updates.
// Nested objects (emergencyContact) are flattened to dot paths so that sending
// one sub-field does not wipe the others.
export function toMongoUpdate(data: Record<string, unknown>) {
  const $set: Record<string, unknown> = {};
  const $unset: Record<string, ""> = {};

  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;

    if (value !== null && typeof value === "object" && !(value instanceof Date)) {
      for (const [subKey, subValue] of Object.entries(value)) {
        if (subValue === undefined) continue;
        if (subValue === null) $unset[`${key}.${subKey}`] = "";
        else $set[`${key}.${subKey}`] = subValue;
      }
      continue;
    }

    if (value === null) $unset[key] = "";
    else $set[key] = value;
  }

  return {
    ...(Object.keys($set).length ? { $set } : {}),
    ...(Object.keys($unset).length ? { $unset } : {}),
  };
}

export type WithoutNulls<T> = {
  [K in keyof T]: Exclude<T[K], null> extends infer V
    ? V extends Date
      ? V
      : V extends object
        ? WithoutNulls<V>
        : V
    : never;
};

// For creates: drop nulls (an empty optional field is simply not stored).
export function stripNulls<T extends object>(data: T): WithoutNulls<T> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === null || value === undefined) continue;
    if (typeof value === "object" && !(value instanceof Date)) {
      const nested = stripNulls(value as Record<string, unknown>);
      if (Object.keys(nested).length) result[key] = nested;
      continue;
    }
    result[key] = value;
  }
  return result as WithoutNulls<T>;
}
