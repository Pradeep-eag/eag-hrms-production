import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Employee from "@/models/Employee";

export async function GET() {
  try {
    await connectDB();

    const employees = await Employee.find()
      .populate("department", "name")
      .populate("designation", "name")
      .sort({ createdAt: -1 });

    return NextResponse.json({
      success: true,
      employees,
    });
  } catch (error) {
    console.error("Get employees error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch employees",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    await connectDB();

    const body = await request.json();

    const {
      firstName,
      lastName,
      email,
      phoneNumber,
      dateOfJoining,
      employmentType,
      gender,
      dateOfBirth,
      personalEmail,
      address,
      workLocation,
    } = body;

    if (
      !firstName ||
      !lastName ||
      !email ||
      !phoneNumber ||
      !dateOfJoining ||
      !employmentType
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Please fill all required fields",
        },
        { status: 400 }
      );
    }

    const existingEmployee = await Employee.findOne({ email });

    if (existingEmployee) {
      return NextResponse.json(
        {
          success: false,
          message: "An employee with this email already exists",
        },
        { status: 409 }
      );
    }

    const employeeCount = await Employee.countDocuments();

    const employeeId = `EMP${String(employeeCount + 1).padStart(4, "0")}`;

    const employee = await Employee.create({
      employeeId,
      firstName,
      lastName,
      email,
      phoneNumber,
      dateOfJoining,
      employmentType,
      gender: gender || undefined,
      dateOfBirth: dateOfBirth || undefined,
      personalEmail: personalEmail || undefined,
      address: address || undefined,
      workLocation: workLocation || undefined,
      employmentStatus: "Active",
    });

    return NextResponse.json(
      {
        success: true,
        message: "Employee created successfully",
        employee,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create employee error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create employee",
      },
      { status: 500 }
    );
  }
}