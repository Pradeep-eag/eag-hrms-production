"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, apiFetch, type Option } from "@/lib/client-api";
import {
  Alert,
  Card,
  Field,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui";

export type EmployeeFormValues = {
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  personalEmail: string;
  gender: string;
  dateOfBirth: string;
  address: string;
  dateOfJoining: string;
  employmentType: string;
  employmentStatus: string;
  workLocation: string;
  department: string;
  designation: string;
  reportingManager: string;
  emergencyContact: {
    contactName: string;
    relationship: string;
    phoneNumber: string;
    alternatePhoneNumber: string;
  };
};

export const emptyEmployeeForm: EmployeeFormValues = {
  firstName: "",
  lastName: "",
  email: "",
  phoneNumber: "",
  personalEmail: "",
  gender: "",
  dateOfBirth: "",
  address: "",
  dateOfJoining: "",
  employmentType: "Full Time",
  employmentStatus: "Active",
  workLocation: "",
  department: "",
  designation: "",
  reportingManager: "",
  emergencyContact: {
    contactName: "",
    relationship: "",
    phoneNumber: "",
    alternatePhoneNumber: "",
  },
};

type ManagerOption = { _id: string; employeeId: string; firstName: string; lastName: string };

// The employee's current department / designation / manager when editing.
// They may be missing from the dropdown lists (deactivated, or beyond the
// first 100 managers), so they are added back to show the real value.
export type CurrentSelections = {
  department?: Option | null;
  designation?: Option | null;
  reportingManager?: ManagerOption | null;
};

function withCurrent<T extends { _id: string }>(list: T[], current?: T | null): T[] {
  return current && !list.some((item) => item._id === current._id) ? [current, ...list] : list;
}

type Props = {
  mode: "create" | "edit";
  initialValues: EmployeeFormValues;
  currentSelections?: CurrentSelections;
  // Employee being edited, so they are left out of the manager list
  employeeId?: string;
  // Show the employment status field (requires employee.exit)
  canChangeStatus?: boolean;
  submitLabel: string;
  cancelHref: string;
  onSubmit: (values: EmployeeFormValues) => Promise<void>;
};

export default function EmployeeForm({
  mode,
  initialValues,
  currentSelections = {},
  employeeId,
  canChangeStatus = false,
  submitLabel,
  cancelHref,
  onSubmit,
}: Props) {
  const [values, setValues] = useState<EmployeeFormValues>(initialValues);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [departmentList, setDepartments] = useState<Option[]>([]);
  const [designationList, setDesignations] = useState<Option[]>([]);
  const [managerList, setManagers] = useState<ManagerOption[]>([]);

  const departments = withCurrent(departmentList, currentSelections.department);
  const designations = withCurrent(designationList, currentSelections.designation);
  const managers = withCurrent(managerList, currentSelections.reportingManager);

  useEffect(() => {
    // Only active departments/designations can be chosen
    apiFetch<{ items: Option[] }>("/api/departments?active=true")
      .then((data) => setDepartments(data.items))
      .catch(() => {});
    apiFetch<{ items: Option[] }>("/api/designations?active=true")
      .then((data) => setDesignations(data.items))
      .catch(() => {});
    // shortcut: only the 100 newest active employees can be picked as manager;
    // replace with a search box when the company passes ~100 employees.
    apiFetch<{ employees: ManagerOption[] }>("/api/employees?status=Active&limit=100")
      .then((data) => setManagers(data.employees.filter((e) => e._id !== employeeId)))
      .catch(() => {});
  }, [employeeId]);

  function handleChange(
    event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) {
    const { name, value } = event.target;

    if (name.startsWith("emergencyContact.")) {
      const key = name.split(".")[1] as keyof EmployeeFormValues["emergencyContact"];
      setValues((prev) => ({
        ...prev,
        emergencyContact: { ...prev.emergencyContact, [key]: value },
      }));
    } else {
      setValues((prev) => ({ ...prev, [name]: value }));
    }

    // Clear the error for a field as soon as the user edits it
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setFieldErrors({});
    setSaving(true);

    try {
      await onSubmit(values);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError("Something went wrong. Please try again.");
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSaving(false);
    }
  }

  // Small helpers to keep the JSX readable
  const text = (
    name: string,
    label: string,
    opts: { required?: boolean; type?: string; placeholder?: string; className?: string } = {}
  ) => (
    <Field label={label} htmlFor={name} required={opts.required} error={fieldErrors[name]} className={opts.className}>
      <input
        id={name}
        name={name}
        type={opts.type ?? "text"}
        required={opts.required}
        placeholder={opts.placeholder}
        value={
          name.startsWith("emergencyContact.")
            ? values.emergencyContact[name.split(".")[1] as keyof EmployeeFormValues["emergencyContact"]]
            : (values[name as keyof EmployeeFormValues] as string)
        }
        onChange={handleChange}
        aria-invalid={Boolean(fieldErrors[name])}
        className={inputClass}
      />
    </Field>
  );

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {error && <Alert tone="error">{error}</Alert>}

      <Card title="Personal Information">
        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-5">
          {text("firstName", "First Name", { required: true })}
          {text("lastName", "Last Name", { required: true })}
          {text("email", "Official Email", { required: true, type: "email", placeholder: "name@eagsoftwares.com" })}
          {text("phoneNumber", "Phone Number", { required: true, type: "tel" })}
          {text("personalEmail", "Personal Email", { type: "email" })}

          <Field label="Gender" htmlFor="gender" error={fieldErrors.gender}>
            <select id="gender" name="gender" value={values.gender} onChange={handleChange} className={inputClass}>
              <option value="">Select gender</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </Field>

          {text("dateOfBirth", "Date of Birth", { type: "date" })}

          <Field label="Address" htmlFor="address" error={fieldErrors.address} className="md:col-span-2">
            <textarea id="address" name="address" rows={3} value={values.address} onChange={handleChange} className={inputClass} />
          </Field>
        </div>
      </Card>

      <Card title="Employment Information">
        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-5">
          {text("dateOfJoining", "Date of Joining", { required: true, type: "date" })}

          <Field label="Employment Type" htmlFor="employmentType" required error={fieldErrors.employmentType}>
            <select id="employmentType" name="employmentType" value={values.employmentType} onChange={handleChange} className={inputClass}>
              <option value="Full Time">Full Time</option>
              <option value="Part Time">Part Time</option>
              <option value="Intern">Intern</option>
              <option value="Contract">Contract</option>
            </select>
          </Field>

          <Field label="Department" htmlFor="department" error={fieldErrors.department}>
            <select id="department" name="department" value={values.department} onChange={handleChange} className={inputClass}>
              <option value="">Not assigned</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>{d.name}</option>
              ))}
            </select>
            {departments.length === 0 && (
              <p className="mt-1 text-xs text-slate-500">
                No departments yet. <Link href="/dashboard/departments" className="text-blue-600 hover:underline">Create one</Link>.
              </p>
            )}
          </Field>

          <Field label="Designation" htmlFor="designation" error={fieldErrors.designation}>
            <select id="designation" name="designation" value={values.designation} onChange={handleChange} className={inputClass}>
              <option value="">Not assigned</option>
              {designations.map((d) => (
                <option key={d._id} value={d._id}>{d.name}</option>
              ))}
            </select>
            {designations.length === 0 && (
              <p className="mt-1 text-xs text-slate-500">
                No designations yet. <Link href="/dashboard/designations" className="text-blue-600 hover:underline">Create one</Link>.
              </p>
            )}
          </Field>

          <Field label="Reporting Manager" htmlFor="reportingManager" error={fieldErrors.reportingManager}>
            <select id="reportingManager" name="reportingManager" value={values.reportingManager} onChange={handleChange} className={inputClass}>
              <option value="">None</option>
              {managers.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.firstName} {m.lastName} ({m.employeeId})
                </option>
              ))}
            </select>
          </Field>

          {text("workLocation", "Work Location", { placeholder: "e.g. Bangalore Office" })}

          {mode === "edit" && canChangeStatus && (
            <Field label="Employment Status" htmlFor="employmentStatus" error={fieldErrors.employmentStatus}>
              <select id="employmentStatus" name="employmentStatus" value={values.employmentStatus} onChange={handleChange} className={inputClass}>
                <option value="Active">Active</option>
                <option value="On Notice Period">On Notice Period</option>
                <option value="Exited">Exited</option>
              </select>
            </Field>
          )}
        </div>
      </Card>

      <Card title="Emergency Contact">
        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-5">
          {text("emergencyContact.contactName", "Contact Name")}
          {text("emergencyContact.relationship", "Relationship", { placeholder: "e.g. Father, Spouse" })}
          {text("emergencyContact.phoneNumber", "Phone Number", { type: "tel" })}
          {text("emergencyContact.alternatePhoneNumber", "Alternate Phone Number", { type: "tel" })}
        </div>
      </Card>

      <div className="flex items-center justify-end gap-3">
        <Link href={cancelHref} className={secondaryButtonClass}>
          Cancel
        </Link>
        <button type="submit" disabled={saving} className={primaryButtonClass}>
          {saving ? "Saving..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
