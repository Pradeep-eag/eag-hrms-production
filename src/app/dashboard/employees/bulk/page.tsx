
"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";

import { useCan } from "@/components/CurrentUserProvider";
import BulkDetailsUpdate from "@/components/employees/BulkDetailsUpdate";
import {
  Alert,
  Card,
  Field,
  PageContainer,
  PageHeader,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client-api";
import {
  DOCUMENT_CATEGORIES,
  MAX_DOCUMENT_BYTES,
  MAX_DOCUMENT_MB,
} from "@/lib/document-categories";

type UploadType = "employee-data" | "employee-details" | "employee-documents";

type EmployeeInput = {
  employeeId: string;
  firstName: string;
  lastName: string;
};

type EmployeeResult = {
  row: number;
  employeeId: string;
  success: boolean;
  message: string;
};

type EmployeeOption = {
  _id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
};

type EmployeeListResponse = {
  employees: EmployeeOption[];
};

type BulkResponse = {
  success: boolean;
  message: string;
  summary: {
    total: number;
    successful: number;
    failed: number;
  };
  results: EmployeeResult[];
};

type EmployeeWorkbookExportResponse = {
  success: boolean;
  message?: string;
  totalEmployees: number;
  headers: string[];
  rows: string[][];
  includedSalary: boolean;
  includedBank: boolean;
};

const MAX_EMPLOYEES = 100;
const MAX_SPREADSHEET_BYTES = 5 * 1024 * 1024;

function normalizeHeader(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function getEmployeeValue(
  row: Record<string, unknown>,
  acceptedHeaders: string[]
): string {
  const key = Object.keys(row).find((header) =>
    acceptedHeaders.includes(normalizeHeader(header))
  );

  if (!key) return "";

  return String(row[key] ?? "").trim();
}

function parseEmployeeRows(file: File): EmployeeInput[] {
  const workbook = XLSX.read(file, { type: "array" });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];

  if (!firstSheet) {
    throw new Error("The selected file does not contain a worksheet.");
  }

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
    firstSheet,
    { defval: "" }
  );

  return rows.map((row) => ({
    employeeId: getEmployeeValue(row, [
      "employeeid",
      "empid",
      "id",
    ]),
    firstName: getEmployeeValue(row, [
      "firstname",
      "givenname",
    ]),
    lastName: getEmployeeValue(row, [
      "lastname",
      "surname",
      "familyname",
    ]),
  }));
}

export default function BulkUploadPage() {
  const can = useCan();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [uploadType, setUploadType] =
    useState<UploadType>("employee-data");

  const [file, setFile] = useState<File | null>(null);
  const [employees, setEmployees] = useState<EmployeeInput[]>([]);
  const [results, setResults] = useState<EmployeeResult[]>([]);
  const [summary, setSummary] =
    useState<BulkResponse["summary"] | null>(null);

  const [employeeOptions, setEmployeeOptions] =
    useState<EmployeeOption[]>([]);
  const [selectedEmployee, setSelectedEmployee] = useState("");
  const [documentCategory, setDocumentCategory] = useState("");

  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  if (!can("employee.create") && !can("employee.read.all")) {
    return (
      <PageContainer>
        <Alert tone="error">
          You do not have permission to access this page.
        </Alert>
      </PageContainer>
    );
  }

  function resetMessages() {
    setError("");
    setNotice("");
  }

  function changeUploadType(value: UploadType) {
    setUploadType(value);
    setFile(null);
    setEmployees([]);
    setResults([]);
    setSummary(null);
    setSelectedEmployee("");
    setDocumentCategory("");
    resetMessages();

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleEmployeeFile(selectedFile: File | null) {
    resetMessages();
    setFile(selectedFile);
    setEmployees([]);
    setResults([]);
    setSummary(null);

    if (!selectedFile) return;

    const extension = selectedFile.name.split(".").pop()?.toLowerCase();

    if (!["xlsx", "xls", "csv"].includes(extension ?? "")) {
      setError("Please select an Excel (.xlsx, .xls) or CSV (.csv) file.");
      setFile(null);
      return;
    }

    if (selectedFile.size > MAX_SPREADSHEET_BYTES) {
      setError("Spreadsheet files must be 5 MB or smaller.");
      setFile(null);
      return;
    }

    try {
      const buffer = await selectedFile.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];

      if (!firstSheet) {
        throw new Error("The selected file does not contain a worksheet.");
      }

      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        firstSheet,
        { defval: "" }
      );

      if (rawRows.length === 0) {
        throw new Error("No employee records were found in this file.");
      }

      if (rawRows.length > MAX_EMPLOYEES) {
        throw new Error(
          `A maximum of ${MAX_EMPLOYEES} employees can be uploaded at once.`
        );
      }

      const parsed = rawRows.map((row) => ({
        employeeId: getEmployeeValue(row, [
          "employeeid",
          "empid",
          "id",
        ]),
        firstName: getEmployeeValue(row, [
          "firstname",
          "givenname",
        ]),
        lastName: getEmployeeValue(row, [
          "lastname",
          "surname",
          "familyname",
        ]),
      }));

      setEmployees(parsed);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to read the selected file."
      );
      setFile(null);
    }
  }

  function validateEmployees() {
    const seen = new Set<string>();
    const errors: string[] = [];

    employees.forEach((employee, index) => {
      const row = index + 2;

      if (!employee.employeeId) {
        errors.push(`Row ${row}: Employee ID is required.`);
      }

      if (!employee.firstName) {
        errors.push(`Row ${row}: First name is required.`);
      }

      if (!employee.lastName) {
        errors.push(`Row ${row}: Last name is required.`);
      }

      const normalizedId = employee.employeeId.toLowerCase();

      if (normalizedId && seen.has(normalizedId)) {
        errors.push(
          `Row ${row}: Duplicate Employee ID ${employee.employeeId}.`
        );
      }

      if (normalizedId) seen.add(normalizedId);
    });

    return errors;
  }

  async function handleEmployeeImport() {
    resetMessages();

    if (!employees.length) {
      setError("Please select a valid employee spreadsheet first.");
      return;
    }

    const validationErrors = validateEmployees();

    if (validationErrors.length) {
      setError(validationErrors.slice(0, 8).join(" "));
      return;
    }

    const confirmed = window.confirm(
      `You are about to import ${employees.length} employees. Continue?`
    );

    if (!confirmed) return;

    try {
      setBusy(true);

      const response = await apiFetch<BulkResponse>(
        "/api/employees/bulk",
        {
          method: "POST",
          body: JSON.stringify({ employees }),
        }
      );

      setSummary(response.summary);
      setResults(response.results);
      setNotice(response.message);

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Employee import failed."
      );
    } finally {
      setBusy(false);
    }
  }

  async function loadEmployees() {
    if (employeeOptions.length) return;

    try {
      setLoadingEmployees(true);
      resetMessages();

      const response = await apiFetch<EmployeeListResponse>(
        "/api/employees?page=1&limit=100"
      );

      setEmployeeOptions(response.employees);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load employees."
      );
    } finally {
      setLoadingEmployees(false);
    }
  }

  async function handleDocumentUpload() {
    resetMessages();

    if (!selectedEmployee) {
      setError("Please select an employee.");
      return;
    }

    if (!documentCategory) {
      setError("Please select a document category.");
      return;
    }

    if (!file) {
      setError("Please select a document file.");
      return;
    }

    if (file.size > MAX_DOCUMENT_BYTES) {
      setError(
        `File must be ${MAX_DOCUMENT_MB} MB or smaller.`
      );
      return;
    }

    const employee = employeeOptions.find(
      (item) => item._id === selectedEmployee
    );

    if (!employee) {
      setError("Please select a valid employee.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("category", documentCategory);

    try {
      setBusy(true);

      await apiFetch(
        `/api/employees/${employee._id}/documents`,
        {
          method: "POST",
          body: formData,
        }
      );

      setNotice(
        `Document uploaded successfully for ${employee.employeeId} - ${employee.firstName} ${employee.lastName}.`
      );

      setFile(null);
      setDocumentCategory("");

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Document upload failed."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleEmployeeExport() {
  try {
    setExporting(true);
    resetMessages();

    const response = await fetch(
      "/api/employees/master-workbook/export",
      {
        method: "GET",
        credentials: "same-origin",
        headers: {
          Accept: "application/json",
        },
      }
    );

    const data =
      (await response.json()) as EmployeeWorkbookExportResponse;

    if (!response.ok || !data.success) {
      throw new Error(
        data.message || "Unable to export employee data."
      );
    }

    if (
      !Array.isArray(data.headers) ||
      data.headers.length !== 167
    ) {
      throw new Error(
        "The export returned an unexpected column structure."
      );
    }

    if (
      !Array.isArray(data.rows) ||
      data.rows.some((row) => row.length !== data.headers.length)
    ) {
      throw new Error(
        "The exported employee records do not match the template columns."
      );
    }

    const worksheet = XLSX.utils.aoa_to_sheet([
      data.headers,
      ...data.rows,
    ]);

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      "Employee Master"
    );

    const today = new Date().toLocaleDateString("en-CA");

    const filename =
      `EAG-HRMS-Employee-Master-Export-${today}.xlsx`;

    XLSX.writeFile(workbook, filename);

    setNotice(
      `Successfully exported ${data.totalEmployees} employee records.`
    );
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "Employee export failed."
    );
  } finally {
    setExporting(false);
  }
}

  return (
    <PageContainer>
      <PageHeader
        title="Bulk Upload"
        description="Import, manage and export employee records."
        actions={
          <Link
            href="/dashboard/employees"
            className={secondaryButtonClass}
          >
            Back to Employees
          </Link>
        }
      />

      {notice && (
        <div className="mb-5">
          <Alert tone="success">{notice}</Alert>
        </div>
      )}

      {error && (
        <div className="mb-5">
          <Alert tone="error">{error}</Alert>
        </div>
      )}

      {can("employee.create") && (
  <Card title="Select Upload Type" className="mb-6">
        <div className="p-5 space-y-4">
          <Field
            label="File category"
            htmlFor="upload-type"
            required
          >
            <select
              id="upload-type"
              value={uploadType}
              onChange={(event) =>
                changeUploadType(event.target.value as UploadType)
              }
              className={inputClass}
              disabled={busy}
            >
              <option value="employee-data">
                Employee Data (Excel / CSV)
              </option>
              {can("employee.update") && can("employee.read.all") && (
                <option value="employee-details">
                  Update Employee Details (Excel / CSV)
                </option>
              )}
              <option value="employee-documents">
                Employee Documents (PDF / JPG / PNG)
              </option>
            </select>
          </Field>

          {uploadType === "employee-data" && (
            <div className="space-y-5">
              <div className="rounded-md border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
                <p className="font-semibold mb-2">
                  Employee spreadsheet format
                </p>
                Your spreadsheet must contain these column headings:
                <ul className="list-disc pl-5 mt-2 space-y-1">
                  <li>employeeId</li>
                  <li>firstName</li>
                  <li>lastName</li>
                </ul>
                Email, phone, date of joining, department,
                designation and employment type are optional and
                will remain blank during this import.
              </div>

              <Field
                label="Choose Excel or CSV file"
                htmlFor="employee-file"
                required
              >
                <input
                  ref={fileInputRef}
                  id="employee-file"
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(event) =>
                    handleEmployeeFile(
                      event.target.files?.[0] ?? null
                    )
                  }
                  className={inputClass}
                  disabled={busy}
                />
              </Field>

              {file && (
                <p className="text-sm text-slate-600">
                  Selected file: <strong>{file.name}</strong>
                </p>
              )}

              {employees.length > 0 && (
                <Card
                  title={`Employee Preview (${employees.length})`}
                >
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50">
                        <tr>
                          {[
                            "Employee ID",
                            "First Name",
                            "Last Name",
                          ].map((heading) => (
                            <th
                              key={heading}
                              className="px-4 py-3 text-left font-semibold text-slate-600"
                            >
                              {heading}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {employees.map((employee, index) => (
                          <tr key={index}>
                            <td className="px-4 py-3">
                              {employee.employeeId || "—"}
                            </td>
                            <td className="px-4 py-3">
                              {employee.firstName || "—"}
                            </td>
                            <td className="px-4 py-3">
                              {employee.lastName || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="p-4">
                    <button
                      type="button"
                      onClick={handleEmployeeImport}
                      disabled={busy}
                      className={primaryButtonClass}
                    >
                      {busy
                        ? "Importing employees..."
                        : `Import ${employees.length} Employees`}
                    </button>
                  </div>
                </Card>
              )}

              {summary && (
                <Card title="Import Results">
                  <div className="p-4 space-y-3">
                    <p>Total records: {summary.total}</p>
                    <p className="text-emerald-700">
                      Successfully imported: {summary.successful}
                    </p>
                    <p className="text-red-700">
                      Failed: {summary.failed}
                    </p>

                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-slate-50">
                          <tr>
                            <th className="p-3 text-left">Row</th>
                            <th className="p-3 text-left">
                              Employee ID
                            </th>
                            <th className="p-3 text-left">
                              Result
                            </th>
                            <th className="p-3 text-left">
                              Message
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {results.map((result) => (
                            <tr key={result.row}>
                              <td className="p-3">{result.row}</td>
                              <td className="p-3">
                                {result.employeeId || "—"}
                              </td>
                              <td className="p-3">
                                {result.success
                                  ? "Success"
                                  : "Failed"}
                              </td>
                              <td className="p-3">
                                {result.message}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <Link
                      href="/dashboard/employees"
                      className={primaryButtonClass}
                    >
                      View Employees
                    </Link>
                  </div>
                </Card>
              )}
            </div>
          )}

          {uploadType === "employee-documents" && (
            <div className="space-y-5">
              <div className="rounded-md border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
                Select an employee and upload a document.
                The document will be stored against that employee&apos;s
                existing profile.
              </div>

              <Field
                label="Employee"
                htmlFor="document-employee"
                required
              >
                <select
                  id="document-employee"
                  value={selectedEmployee}
                  onFocus={loadEmployees}
                  onChange={(event) =>
                    setSelectedEmployee(event.target.value)
                  }
                  className={inputClass}
                  disabled={loadingEmployees || busy}
                >
                  <option value="">
                    {loadingEmployees
                      ? "Loading employees..."
                      : "Select employee"}
                  </option>
                  {employeeOptions.map((employee) => (
                    <option
                      key={employee._id}
                      value={employee._id}
                    >
                      {employee.employeeId} - {employee.firstName}{" "}
                      {employee.lastName}
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label="Document category"
                htmlFor="document-category"
                required
              >
                <select
                  id="document-category"
                  value={documentCategory}
                  onChange={(event) =>
                    setDocumentCategory(event.target.value)
                  }
                  className={inputClass}
                  disabled={busy}
                >
                  <option value="">Select document type</option>
                  {DOCUMENT_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label={`Document file (PDF, JPG or PNG, maximum ${MAX_DOCUMENT_MB} MB)`}
                htmlFor="document-file"
                required
              >
                <input
                  ref={fileInputRef}
                  id="document-file"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  onChange={(event) =>
                    setFile(event.target.files?.[0] ?? null)
                  }
                  className={inputClass}
                  disabled={busy}
                />
              </Field>

              {file && (
                <p className="text-sm text-slate-600">
                  Selected file: <strong>{file.name}</strong>
                </p>
              )}

              <button
                type="button"
                onClick={handleDocumentUpload}
                disabled={busy}
                className={primaryButtonClass}
              >
                {busy ? "Uploading..." : "Upload Document"}
              </button>
            </div>
          )}

          {uploadType === "employee-details" && (
            <p className="text-sm text-slate-600">
              Fill in or correct details (email, phone, gender, joining date, department and more) for
              many existing employees at once, using the steps below.
            </p>
          )}
        </div>
            </Card>
)}

{can("employee.read.all") && (
  <Card title="Export Employee Data" className="mb-6">
    <div className="p-5 space-y-4">
      <p className="text-sm text-slate-600">
        Export all employee records currently stored in the HRMS
        into the 167-column employee master Excel format.
        Existing portal data will not be modified.
      </p>

      <p className="text-sm text-slate-600">
        Salary and bank information will be included only when
        your account has the corresponding permissions.
      </p>

      <button
        type="button"
        onClick={handleEmployeeExport}
        disabled={exporting}
        className={primaryButtonClass}
      >
        {exporting
          ? "Exporting employee data..."
          : "Export All Employee Data"}
      </button>
    </div>
  </Card>
)}

{can("employee.create") &&
  uploadType === "employee-details" && <BulkDetailsUpdate />}
    </PageContainer>
  );
}
