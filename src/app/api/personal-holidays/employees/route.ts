
import { NextResponse } from "next/server";

import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import Employee from "@/models/Employee";
import PersonalHoliday from "@/models/PersonalHoliday";

export async function GET() {
  try {
    const auth = await authorize(["employee.read.all"]);

    if (!auth.ok) {
      return auth.response;
    }

    await connectDB();

    const employees = await Employee.find({})
      .select("employeeId firstName lastName employmentStatus")
      .sort({ firstName: 1, lastName: 1 })
      .lean();

    const employeeIds = employees.map((employee) => employee._id);

    const personalHolidayRecords = await PersonalHoliday.find({
      employee: { $in: employeeIds },
    }).lean();

    const holidaysByEmployee = new Map(
      personalHolidayRecords.map((record) => [
        String(record.employee),
        record.holidays ?? [],
      ])
    );

    const result = employees.map((employee) => ({
      _id: String(employee._id),
      employeeId: employee.employeeId,
      firstName: employee.firstName,
      lastName: employee.lastName,
      employmentStatus: employee.employmentStatus,
      holidays: holidaysByEmployee.get(String(employee._id)) ?? [],
    }));

    return NextResponse.json({ employees: result });
  } catch (error) {
    console.error("GET /api/personal-holidays/employees error:", error);

    return NextResponse.json(
      { error: "Unable to load employees' personal holidays." },
      { status: 500 }
    );
  }
}
