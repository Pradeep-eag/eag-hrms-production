
import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import EmployeeDetailsChangeRequest from "@/models/EmployeeDetailsChangeRequest";
import { readEmployeeDetailsWorkbook } from "@/lib/employee-details-workbooks";

const XLSX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

type RouteContext = {
  params: Promise<{
    requestId: string;
  }>;
};

function safeDownloadFileName(fileName: string): string {
  const cleaned = fileName
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[\\/]/g, "_")
    .replace(/[";]/g, "_")
    .trim();

  if (!cleaned || !cleaned.toLowerCase().endsWith(".xlsx")) {
    return "employee-details-request.xlsx";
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

export async function GET(
  _request: Request,
  context: RouteContext
) {
  try {
    const auth = await authorize([
      "employee.details.request.read.all",
    ]);

    if (!auth.ok) {
      return auth.response;
    }

    if (
      auth.user.role !== "HR" &&
      auth.user.role !== "SUPER_ADMIN"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "You are not authorized to download this workbook.",
        },
        { status: 403 }
      );
    }

    const { requestId } = await context.params;

    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid employee details request ID.",
        },
        { status: 400 }
      );
    }

    await connectDB();

    const changeRequest =
      await EmployeeDetailsChangeRequest.findById(requestId)
        .select(
          "originalWorkbookFileId originalFileName originalFileSize originalContentType"
        )
        .lean();

    if (!changeRequest) {
      return NextResponse.json(
        {
          success: false,
          message: "Employee details change request not found.",
        },
        { status: 404 }
      );
    }

    if (!changeRequest.originalWorkbookFileId) {
      return NextResponse.json(
        {
          success: false,
          message: "The original workbook is not available.",
        },
        { status: 404 }
      );
    }

    const workbook = await readEmployeeDetailsWorkbook(
      changeRequest.originalWorkbookFileId.toString()
    );

    if (
      changeRequest.originalFileSize &&
      workbook.length !== changeRequest.originalFileSize
    ) {
      console.error(
        "Employee details workbook size mismatch:",
        requestId
      );

      return NextResponse.json(
        {
          success: false,
          message: "The stored workbook could not be verified.",
        },
        { status: 500 }
      );
    }

    const fileName = safeDownloadFileName(
      changeRequest.originalFileName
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
    console.error(
      "Employee details workbook download error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message: "Unable to download the original workbook.",
      },
      { status: 500 }
    );
  }
}
