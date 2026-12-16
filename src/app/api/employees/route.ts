import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { escapeRegex, isDuplicateKeyError, isValidObjectId, jsonError, readJson } from "@/lib/api";
import { employeeReadScope, SENSITIVE_EMPLOYEE_FIELDS } from "@/lib/employee-access";
import { nextEmployeeId } from "@/lib/employee-id";
import { EMPLOYMENT_STATUSES, stripNulls, validateEmployeeInput } from "@/lib/validation";
import Employee from "@/models/Employee";
import "@/models/Department";
import "@/models/Designation";

const MAX_PAGE_SIZE = 100;

// GET /api/employees?q=&department=&designation=&status=&page=&limit=
export async function GET(request: Request) {
  const auth = await authorize([
    "employee.read.all",
    "employee.read.team",
    "employee.read.self",
  ]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();

    const scope = employeeReadScope(auth.user);
    if (!scope) {
      return NextResponse.json({ success: true, employees: [], total: 0, page: 1, limit: 0 });
    }

    const { searchParams } = new URL(request.url);
    const filters: Record<string, unknown>[] = [scope];

    const q = searchParams.get("q")?.trim();
    if (q) {
      const pattern = new RegExp(escapeRegex(q), "i");
      filters.push({
        $or: [
          { firstName: pattern },
          { lastName: pattern },
          { employeeId: pattern },
          { email: pattern },
        ],
      });
    }

    for (const key of ["department", "designation"] as const) {
      const value = searchParams.get(key);
      if (value) {
        if (!isValidObjectId(value)) return jsonError(`Invalid ${key}`, 400);
        filters.push({ [key]: value });
      }
    }

    const status = searchParams.get("status");
    if (status) {
      if (!(EMPLOYMENT_STATUSES as readonly string[]).includes(status)) {
        return jsonError("Invalid status", 400);
      }
      filters.push({ employmentStatus: status });
    }

    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const limit = Math.min(
      MAX_PAGE_SIZE,
      Math.max(1, Number(searchParams.get("limit")) || 20)
    );

    const where = filters.length === 1 ? filters[0] : { $and: filters };

    const [employees, total] = await Promise.all([
      Employee.find(where)
        .select(SENSITIVE_EMPLOYEE_FIELDS) // never needed in a list view
        .populate("department", "name")
        .populate("designation", "name")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Employee.countDocuments(where),
    ]);

    return NextResponse.json({ success: true, employees, total, page, limit });
  } catch (error) {
    console.error("Get employees error:", error);
    return jsonError("Failed to fetch employees", 500);
  }
}

// POST /api/employees
export async function POST(request: Request) {
  const auth = await authorize(["employee.create"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await readJson(request);
    const { data, errors } = validateEmployeeInput(body, { partial: false });

    if (Object.keys(errors).length > 0) {
      return jsonError("Please correct the highlighted fields", 400, errors);
    }

    await connectDB();

    if (await Employee.exists({ email: data.email })) {
      return jsonError("An employee with this email already exists", 409, {
        email: "This email is already in use",
      });
    }

    if (data.reportingManager && !(await Employee.exists({ _id: data.reportingManager }))) {
      return jsonError("Team manager not found", 400, {
        reportingManager: "Select a valid team manager",
      });
    }

    const employee = await Employee.create({
      ...stripNulls(data),
      employeeId: await nextEmployeeId(),
      employmentStatus: "Active",
    });

    return NextResponse.json(
      { success: true, message: "Employee created successfully", employee },
      { status: 201 }
    );
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return jsonError("An employee with this email already exists", 409);
    }
    console.error("Create employee error:", error);
    return jsonError("Failed to create employee", 500);
  }
}
