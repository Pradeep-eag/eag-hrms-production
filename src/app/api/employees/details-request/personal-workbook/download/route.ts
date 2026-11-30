import mongoose from "mongoose";
import { NextResponse } from "next/server";

import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import EmployeePersonalWorkbook from "@/models/EmployeePersonalWorkbook";
import { readEmployeeDetailsWorkbook } from "@/lib/employee-details-workbooks";

const XLSX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function safeDownloadFileName(fileName: string): string {
  const cleaned = fileName
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[\\/]/g, "_")
    .replace(/[";]/g, "_")
    .trim();

  if (!cleaned || !cleaned.toLowerCase().endsWith(".xlsx")) {
    return "employee-personal-details.xlsx";
  }

  return cleaned;
}

function encodeFileName(fileName: string): string {
  return encodeURIComponent(fileName).replace(
    /['()*]/g,
    (character) =>
      `%${character.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

export async function GET() {
  try {
    const auth = await authorize([
      "employee.details.request.submit.self",
    ]);

    if (!auth.ok) {
      return auth.response;
    }

    if (auth.user.role !== "EMPLOYEE") {
      return NextResponse.json(
        {
          success: false,
          message: "Only employees can download their personal workbook.",
        },
        { status: 403 }
      );
    }

    if (
      !auth.user.employeeId ||
      !mongoose.Types.ObjectId.isValid(auth.user.employeeId)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Your employee account is not linked to a valid employee record.",
        },
        { status: 400 }
      );
    }

    await connectDB();

    const personalWorkbook =
      await EmployeePersonalWorkbook.findOne({
        employee: new mongoose.Types.ObjectId(auth.user.employeeId),
      })
        .select("fileId originalFileName contentType size")
        .lean();

    if (!personalWorkbook) {
      return NextResponse.json(
        {
          success: false,
          message: "You do not have a saved personal workbook yet.",
        },
        { status: 404 }
      );
    }

    const workbook = await readEmployeeDetailsWorkbook(
      personalWorkbook.fileId.toString()
    );

    if (workbook.length !== personalWorkbook.size) {
      console.error(
        "Employee personal workbook size mismatch:",
        auth.user.employeeId
      );

      return NextResponse.json(
        {
          success: false,
          message: "Your saved personal workbook could not be verified.",
        },
        { status: 500 }
      );
    }

    const fileName = safeDownloadFileName(
      personalWorkbook.originalFileName
    );

    const headers = new Headers({
      "Content-Type": XLSX_CONTENT_TYPE,
      "Content-Length": String(workbook.length),
      "Content-Disposition":
        `attachment; filename="${fileName}"; ` +
        `filename*=UTF-8''${encodeFileName(fileName)}`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    });

    return new NextResponse(new Uint8Array(workbook), {
      status: 200,
      headers,
    });
  } catch (error) {
    console.error("Employee personal workbook download error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to download your personal workbook.",
      },
      { status: 500 }
    );
  }
}
