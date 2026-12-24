
import { NextResponse } from "next/server";

import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { jsonError, readJson } from "@/lib/api";
import { validateHoliday } from "@/lib/leave";
import { MAX_HOLIDAY_ROWS, type HolidayRow } from "@/lib/holiday-sheet";

import Employee from "@/models/Employee";
import PersonalHoliday from "@/models/PersonalHoliday";

export async function GET(request: Request) {
  const auth = await authorize(["holiday.personal.upload.self"]);
  if (!auth.ok) return auth.response;

  if (!auth.user.employeeId) {
    return jsonError("Your login is not linked to an employee record", 403);
  }

  try {
    const year = new URL(request.url).searchParams.get("year");

    if (year && !/^\d{4}$/.test(year)) {
      return jsonError("Invalid year", 400);
    }

    await connectDB();

    const record = await PersonalHoliday.findOne({
      employee: auth.user.employeeId,
    }).lean();

    const holidays = (record?.holidays ?? []).filter((holiday) =>
      year ? holiday.date.startsWith(`${year}-`) : true
    );

    return NextResponse.json({ success: true, holidays });
  } catch (error) {
    console.error("Get personal holidays error:", error);
    return jsonError("Failed to fetch your personal holidays", 500);
  }
}

export async function POST(request: Request) {
  const auth = await authorize(["holiday.personal.upload.self"]);
  if (!auth.ok) return auth.response;

  if (!auth.user.employeeId) {
    return jsonError("Your login is not linked to an employee record", 403);
  }

  try {
    const body = (await readJson(request)) as {
      employeeId?: unknown;
      rows?: unknown;
    } | null;

    if (
      typeof body?.employeeId !== "string" ||
      !body.employeeId.trim()
    ) {
      return jsonError("Employee ID is missing from the uploaded workbook", 400);
    }

    if (!Array.isArray(body.rows) || body.rows.length === 0) {
      return jsonError("The file has no holiday rows", 400);
    }

    if (body.rows.length > MAX_HOLIDAY_ROWS) {
      return jsonError(
        `At most ${MAX_HOLIDAY_ROWS} holidays per file`,
        400
      );
    }

    await connectDB();

    // Always resolve the employee from the authenticated session.
    const employee = await Employee.findById(auth.user.employeeId)
      .select("employeeId")
      .lean();

    if (!employee) {
      return jsonError("Your employee record could not be found", 403);
    }

    // The uploaded workbook must belong to the signed-in employee.
    if (
      body.employeeId.trim() !== String(employee.employeeId).trim()
    ) {
      return jsonError(
        "The Employee ID in this workbook does not match your account. Please upload the individual leave file provided to you by HR.",
        403
      );
    }

    const rows: HolidayRow[] = body.rows.map(
      (value: unknown, index: number) => {
        const row = (value ?? {}) as Record<string, unknown>;

        return {
          row: Number.isInteger(row.row)
            ? (row.row as number)
            : index + 2,
          date: typeof row.date === "string" ? row.date.trim() : "",
          name: typeof row.name === "string" ? row.name.trim() : "",
        };
      }
    );

    const validated: { date: string; name: string }[] = [];
    const seen = new Set<string>();
    const errors: string[] = [];

    for (const row of rows) {
      const result = validateHoliday({
        date: row.date,
        name: row.name,
      });

      if (result.error || !result.data) {
        errors.push(`Row ${row.row}: ${result.error ?? "Invalid holiday"}`);
        continue;
      }

      if (seen.has(result.data.date)) {
        errors.push(`Row ${row.row}: Duplicate date ${result.data.date}`);
        continue;
      }

      seen.add(result.data.date);
      validated.push(result.data);
    }

    // Never replace the existing list with a partially valid upload.
    if (errors.length > 0) {
      return NextResponse.json(
        {
          success: false,
          message: "The file contains invalid rows. Nothing was saved.",
          errors,
        },
        { status: 400 }
      );
    }

    await PersonalHoliday.findOneAndUpdate(
      { employee: auth.user.employeeId },
      {
        $set: {
          holidays: validated,
        },
      },
      {
        upsert: true,
        returnDocument: "after",
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );

    return NextResponse.json({
      success: true,
      message: `${validated.length} personal holidays saved successfully. Your previous list has been replaced.`,
      count: validated.length,
    });
  } catch (error) {
    console.error("Save personal holidays error:", error);
    return jsonError("Failed to save personal holidays", 500);
  }
}
