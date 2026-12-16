import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { authorize } from "@/lib/session";
import {
  EMPLOYEE_WORKBOOK_COLUMN_COUNT,
  EMPLOYEE_WORKBOOK_HEADERS,
} from "@/lib/employee-workbook";

const WORKBOOK_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export async function GET() {
  const auth = await authorize(["employee.details.request.submit.self"]);

  if (!auth.ok) {
    return auth.response;
  }

  try {
    if (
      EMPLOYEE_WORKBOOK_HEADERS.length !== EMPLOYEE_WORKBOOK_COLUMN_COUNT
    ) {
      throw new Error("Employee workbook header count does not match.");
    }

    // The template intentionally contains headers only.
    // No employee information is read from the database or added.
    const worksheet = XLSX.utils.aoa_to_sheet([
      EMPLOYEE_WORKBOOK_HEADERS,
    ]);

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      "Employee Master"
    );

    const workbookBuffer = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    }) as Buffer;

    return new NextResponse(new Uint8Array(workbookBuffer), {
      status: 200,
      headers: {
        "Content-Type": WORKBOOK_CONTENT_TYPE,
        "Content-Disposition":
          'attachment; filename="EAG-HRMS-Employee-Details-Template.xlsx"',
        "Content-Length": String(workbookBuffer.length),
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("Employee details template generation failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to generate the employee details template.",
      },
      { status: 500 }
    );
  }
}
