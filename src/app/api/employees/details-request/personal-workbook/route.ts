import mongoose from "mongoose";
import { NextResponse } from "next/server";

import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import EmployeePersonalWorkbook from "@/models/EmployeePersonalWorkbook";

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
          message: "Only employees can access their personal workbook.",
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
        .select("originalFileName size updatedAt")
        .lean();

    return NextResponse.json(
      {
        success: true,
        hasPersonalWorkbook: Boolean(personalWorkbook),
        workbook: personalWorkbook
          ? {
              fileName: personalWorkbook.originalFileName,
              size: personalWorkbook.size,
              updatedAt: personalWorkbook.updatedAt,
            }
          : null,
      },
      {
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Personal workbook status error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to check your personal workbook.",
      },
      { status: 500 }
    );
  }
}
