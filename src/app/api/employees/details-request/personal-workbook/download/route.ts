
import { createHash, timingSafeEqual } from "node:crypto";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { readEmployeeDetailsWorkbook } from "@/lib/employee-details-workbooks";
import EmployeePersonalWorkbook from "@/models/EmployeePersonalWorkbook";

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

function verifyWorkbookHash(
  workbook: Buffer,
  storedHash: unknown
): boolean {
  if (
    typeof storedHash !== "string" ||
    !/^[a-f0-9]{64}$/i.test(storedHash)
  ) {
    return false;
  }

  const actualHash = createHash("sha256")
    .update(workbook)
    .digest();

  const expectedHash = Buffer.from(storedHash, "hex");

  return (
    expectedHash.length === actualHash.length &&
    timingSafeEqual(expectedHash, actualHash)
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
          message:
            "Your employee account is not linked to a valid employee record.",
        },
        { status: 400 }
      );
    }

    await connectDB();

    const personalWorkbook =
      await EmployeePersonalWorkbook.findOne({
        employee: new mongoose.Types.ObjectId(auth.user.employeeId),
      })
        .select("fileId originalFileName contentType size sha256")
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

    if (!verifyWorkbookHash(workbook, personalWorkbook.sha256)) {
      console.error(
        "Employee personal workbook SHA-256 verification failed:",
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
