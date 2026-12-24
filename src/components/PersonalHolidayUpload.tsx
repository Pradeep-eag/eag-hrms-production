
"use client";

import { useRef, useState } from "react";
import * as XLSX from "xlsx";

import {
  Alert,
  Card,
  primaryButtonClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client-api";

type HolidayRow = {
  row: number;
  date: string;
  name: string;
};

const MONTHS: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

function normalizeText(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

function toIsoDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value);

    if (!parsed) return null;

    return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(
      parsed.d
    ).padStart(2, "0")}`;
  }

  if (typeof value !== "string") return null;

  const input = value.trim();
  if (!input) return null;

  const isoMatch = input.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);

  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  const numericMatch = input.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);

  if (numericMatch) {
    const [, day, month, year] = numericMatch;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  const monthMatch = input.match(
    /^(\d{1,2})-?([A-Za-z]{3})-?(\d{2}|\d{4})$/
  );

  if (monthMatch) {
    const [, day, monthText, yearText] = monthMatch;
    const month = MONTHS[monthText.toLowerCase()];

    if (!month) return null;

    const year =
      yearText.length === 2 ? `20${yearText}` : yearText;

    return `${year}-${month}-${day.padStart(2, "0")}`;
  }

  return null;
}

function parseWorkbook(buffer: ArrayBuffer): {
  employeeId: string;
  rows: HolidayRow[];
} {
  const workbook = XLSX.read(buffer, {
    type: "array",
    cellDates: true,
  });

  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error("The uploaded workbook does not contain a worksheet.");
  }

  const sheet = workbook.Sheets[sheetName];

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: null,
    raw: true,
    blankrows: false,
  });

  const headerIndex = matrix.findIndex(
    (row) =>
      normalizeText(row[0]) === "employee id" &&
      normalizeText(row[1]) === "employee full name"
  );

  if (headerIndex < 0) {
    throw new Error(
      'The uploaded workbook does not match the HR leave format. Employee ID and Employee Full Name headings were not found.'
    );
  }

  const headers = matrix[headerIndex];

  const employeeRows = matrix
    .slice(headerIndex + 1)
    .map((row, index) => ({
      values: row,
      excelRow: headerIndex + index + 2,
    }))
    .filter(({ values }) => {
      return values.some(
        (value) => value !== null && value !== undefined && String(value).trim() !== ""
      );
    });

  if (employeeRows.length !== 1) {
    throw new Error(
      "The workbook must contain exactly one employee's details. Please upload the individual file provided to you by HR."
    );
  }

  const employeeRow = employeeRows[0];
  const employeeId = String(employeeRow.values[0] ?? "").trim();
  const employeeName = String(employeeRow.values[1] ?? "").trim();

  if (!employeeId || !employeeName) {
    throw new Error(
      "Employee ID or Employee Full Name is missing from the workbook."
    );
  }

  const rows: HolidayRow[] = [];

  // The HR workbook stores holiday names in columns E–S.
  // Corresponding employee dates are in the same columns of the employee row.
  for (let column = 4; column < headers.length; column += 1) {
    const name = String(headers[column] ?? "").trim();
    const value = employeeRow.values[column];

    if (value === null || value === undefined || String(value).trim() === "") {
      continue;
    }

    if (!name) {
      throw new Error(
        `A holiday date is present in column ${column + 1}, but its holiday name is missing.`
      );
    }

    const date = toIsoDate(value);

    if (!date) {
      throw new Error(
        `Invalid date in Excel row ${employeeRow.excelRow}, column ${column + 1}. Please correct it and upload again.`
      );
    }

    rows.push({
      row: employeeRow.excelRow,
      date,
      name,
    });
  }

  if (rows.length === 0) {
    throw new Error("No personal holiday dates were found in the workbook.");
  }

  if (rows.length > 200) {
    throw new Error("The workbook contains too many holiday dates.");
  }

  return { employeeId, rows };
}

export default function PersonalHolidayUpload({
  onSaved,
}: {
  onSaved: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [fileName, setFileName] = useState("");

  async function chooseFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    setError("");
    setNotice("");
    setFileName("");

    if (!file) return;

    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      setError("Please upload the Excel leave file provided by HR (.xlsx or .xls).");
      event.target.value = "";
      return;
    }

    if (busy) return;

    setBusy(true);
    setFileName(file.name);

    try {
      const parsed = parseWorkbook(await file.arrayBuffer());

      const confirmed = window.confirm(
        `Found ${parsed.rows.length} holiday dates for Employee ID ${parsed.employeeId}.\n\nUploading this file will replace your existing personal holiday list. Continue?`
      );

      if (!confirmed) {
        setFileName("");
        return;
      }

      const result = await apiFetch<{ message: string }>(
        "/api/personal-holidays",
        {
          method: "POST",
          body: JSON.stringify({
            employeeId: parsed.employeeId,
            rows: parsed.rows,
          }),
        }
      );

      setNotice(result.message);
      onSaved();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to upload the leave file. Please try again."
      );
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <Card title="Upload Your Personal Holidays">
      <div className="space-y-4 p-6">
        <p className="text-sm text-slate-600">
          Upload the individual Excel leave file provided to you by HR.
          Your holiday dates will appear in your personal calendar alongside
          company holidays.
        </p>

        <Alert tone="info">
          Every successful new upload replaces your previous personal holiday
          list. It does not change company holidays or your leave balance.
        </Alert>

        <div className="flex flex-wrap items-center gap-3">
          <label
            className={`${primaryButtonClass} ${
              busy ? "cursor-not-allowed opacity-60" : "cursor-pointer"
            }`}
          >
            {busy ? "Uploading..." : "Upload Leave File"}

            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={chooseFile}
              disabled={busy}
              className="sr-only"
            />
          </label>

          {fileName && (
            <span className="text-sm text-slate-600">
              {fileName}
            </span>
          )}
        </div>

        {error && <Alert tone="error">{error}</Alert>}
        {notice && <Alert tone="success">{notice}</Alert>}
      </div>
    </Card>
  );
}
