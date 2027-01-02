
import * as XLSX from "xlsx";
import mammoth from "mammoth";

import {
  columnKey,
  DETAIL_COLUMNS,
  MAX_DETAIL_ROWS,
  rowFromSheet,
  type DetailRow,
} from "@/lib/employee-sheet";

export type EmployeeFileFormat =
  | "xlsx"
  | "xls"
  | "csv"
  | "txt"
  | "docx"
  | "pdf";

export type EmployeeFileParseResult = {
  format: EmployeeFileFormat;
  rows: DetailRow[];
  warnings: string[];
};

const MAX_FILE_SIZE = 15 * 1024 * 1024;
const MAX_PDF_PAGES = 60;

const HEADER_BY_KEY = new Map(
  DETAIL_COLUMNS.map((column) => [column.key, column.header])
);

function getFormat(fileName: string): EmployeeFileFormat {
  const extension = fileName.split(".").pop()?.toLowerCase();

  switch (extension) {
    case "xlsx":
    case "xls":
    case "csv":
    case "txt":
    case "docx":
    case "pdf":
      return extension;

    default:
      throw new Error(
        "Unsupported file format. Choose XLSX, XLS, CSV, TXT, DOCX or PDF."
      );
  }
}

function validateFile(file: File): EmployeeFileFormat {
  if (!file.size) {
    throw new Error("The selected file is empty.");
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new Error("The maximum supported file size is 15 MB.");
  }

  return getFormat(file.name);
}

function normalizeRows(
  rawRows: Record<string, unknown>[]
): DetailRow[] {
  const rows = rawRows
    .map(rowFromSheet)
    .filter((row) => Object.keys(row).length > 0);

  if (!rows.length) {
    throw new Error(
      "No employee records were found. Check the file headings and contents."
    );
  }

  if (rows.length > MAX_DETAIL_ROWS) {
    throw new Error(
      `A maximum of ${MAX_DETAIL_ROWS} employees can be processed at once.`
    );
  }

  if (!rows.some((row) => row.employeeId)) {
    throw new Error(
      'No "Employee ID" column or labelled Employee ID was found. Employees must be matched using Employee ID.'
    );
  }

  return rows;
}

function parseSpreadsheet(
  buffer: ArrayBuffer
): DetailRow[] {
  const workbook = XLSX.read(buffer, {
    type: "array",
    raw: true,
    cellDates: false,
  });

  const firstSheetName = workbook.SheetNames[0];

  if (!firstSheetName) {
    throw new Error("The spreadsheet contains no worksheets.");
  }

  const sheet = workbook.Sheets[firstSheetName];

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
    sheet,
    {
      defval: "",
      raw: true,
    }
  );

  return normalizeRows(rawRows);
}

function splitDelimitedLine(
  line: string,
  delimiter: string
): string[] {
  return line.split(delimiter).map((value) => value.trim());
}

function findTableDelimiter(
  lines: string[]
): string | null {
  const delimiters = ["\t", "|", ";"];

  for (const delimiter of delimiters) {
    const header = lines.find((line) => {
      const cells = splitDelimitedLine(line, delimiter);

      const mapped = cells
        .map(columnKey)
        .filter(Boolean);

      return (
        mapped.includes("employeeId") &&
        mapped.length >= 2
      );
    });

    if (header) return delimiter;
  }

  return null;
}

function parseDelimitedText(
  lines: string[],
  delimiter: string
): DetailRow[] {
  const headerIndex = lines.findIndex((line) => {
    const cells = splitDelimitedLine(line, delimiter);

    const mapped = cells
      .map(columnKey)
      .filter(Boolean);

    return (
      mapped.includes("employeeId") &&
      mapped.length >= 2
    );
  });

  if (headerIndex < 0) {
    throw new Error("Could not identify an employee table heading.");
  }

  const headers = splitDelimitedLine(
    lines[headerIndex],
    delimiter
  );

  const rawRows: Record<string, unknown>[] = [];

  for (const line of lines.slice(headerIndex + 1)) {
    if (!line.trim()) continue;

    const values = splitDelimitedLine(line, delimiter);

    if (!values.some(Boolean)) continue;

    const raw: Record<string, unknown> = {};

    headers.forEach((header, index) => {
      const value = values[index] ?? "";

      if (header && value.trim()) {
        raw[header] = value;
      }
    });

    rawRows.push(raw);
  }

  return normalizeRows(rawRows);
}

function parseLabelledText(
  lines: string[]
): DetailRow[] {
  const rawRows: Record<string, unknown>[] = [];

  let current: Record<string, unknown> = {};

  function finishRecord() {
    if (!Object.keys(current).length) return;

    rawRows.push(current);
    current = {};
  }

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed) {
      if (current["Employee ID"]) {
        finishRecord();
      }
      continue;
    }

    const separatorIndex = trimmed.search(/[:=]/);

    if (separatorIndex <= 0) continue;

    const label = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();

    if (!label || !value) continue;

    const key = columnKey(label);

    if (!key) continue;

    const header = HEADER_BY_KEY.get(key);

    if (!header) continue;

    if (key === "employeeId" && current["Employee ID"]) {
      finishRecord();
    }

    current[header] = value;
  }

  finishRecord();

  return normalizeRows(rawRows);
}

function parsePlainText(text: string): DetailRow[] {
  const lines = text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0);

  if (!lines.length) {
    throw new Error("The document contains no readable text.");
  }

  const delimiter = findTableDelimiter(lines);

  if (delimiter) {
    return parseDelimitedText(lines, delimiter);
  }

  return parseLabelledText(lines);
}

async function parseDocx(
  buffer: ArrayBuffer
): Promise<DetailRow[]> {
  const result = await mammoth.extractRawText({
    arrayBuffer: buffer,
  });

  return parsePlainText(result.value);
}

async function parsePdf(
  buffer: ArrayBuffer
): Promise<DetailRow[]> {
  const pdfjs = await import("pdfjs-dist");

  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();

  const loadingTask = pdfjs.getDocument({
  data: new Uint8Array(buffer),
});

const document = await loadingTask.promise;

  try {
    if (document.numPages > MAX_PDF_PAGES) {
      throw new Error(
        `PDF contains ${document.numPages} pages. The maximum supported is ${MAX_PDF_PAGES} pages.`
      );
    }

    const lines: string[] = [];

    for (
      let pageNumber = 1;
      pageNumber <= document.numPages;
      pageNumber++
    ) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();

      const pageItems = content.items
        .filter(
          (item): item is typeof item & {
            str: string;
            transform: number[];
          } =>
            "str" in item &&
            "transform" in item &&
            typeof item.str === "string"
        )
        .map((item) => ({
          text: item.str.trim(),
          x: item.transform[4],
          y: item.transform[5],
        }))
        .filter((item) => item.text);

      // Group text items by their vertical position.
      // This helps preserve rows in ordinary PDF tables.
      const grouped = new Map<number, typeof pageItems>();

      for (const item of pageItems) {
        const y = Math.round(item.y / 3) * 3;
        const existing = grouped.get(y) ?? [];

        existing.push(item);
        grouped.set(y, existing);
      }

      const orderedLines = [...grouped.entries()]
        .sort(([a], [b]) => b - a)
        .map(([, items]) =>
          items
            .sort((a, b) => a.x - b.x)
            .map((item) => item.text)
            .join(" ")
        );

      lines.push(...orderedLines);
      lines.push("");
    }

    if (!lines.some((line) => line.trim())) {
      throw new Error(
        "This PDF contains no extractable text. It may be scanned or image-based. OCR support will be added in the next stage."
      );
    }

    return parsePlainText(lines.join("\n"));
  } finally {
  await loadingTask.destroy();
}
}

export async function parseEmployeeFile(
  file: File
): Promise<EmployeeFileParseResult> {
  const format = validateFile(file);
  const buffer = await file.arrayBuffer();

  let rows: DetailRow[];

  switch (format) {
    case "xlsx":
    case "xls":
    case "csv":
      rows = parseSpreadsheet(buffer);
      break;

    case "txt":
      rows = parsePlainText(
        new TextDecoder("utf-8").decode(buffer)
      );
      break;

    case "docx":
      rows = await parseDocx(buffer);
      break;

    case "pdf":
      rows = await parsePdf(buffer);
      break;
  }

  return {
    format,
    rows,
    warnings: [],
  };
}
