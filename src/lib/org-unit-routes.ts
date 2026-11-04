import { NextResponse } from "next/server";
import type { Model } from "mongoose";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isDuplicateKeyError, isValidObjectId, jsonError, readJson } from "@/lib/api";
import { toMongoUpdate, validateOrgUnitInput } from "@/lib/validation";
import type { Permission } from "@/lib/permissions";
import Employee from "@/models/Employee";
import Department from "@/models/Department";
import Designation from "@/models/Designation";

// Departments and designations have the same shape (name, description,
// isActive) and the same rules, so both are served by these shared handlers.

type OrgUnitConfig = {
  model: Model<{ name: string; description?: string; isActive: boolean }>;
  label: string; // "Department"
  employeeField: "department" | "designation";
  readPermission: Permission;
  managePermission: Permission;
};

type RouteContext = { params: Promise<{ id: string }> };

export function createOrgUnitCollectionRoutes(config: OrgUnitConfig) {
  const { model, label, employeeField, readPermission, managePermission } = config;

  // GET ?active=true returns only active items (for dropdowns)
  async function GET(request: Request) {
    const auth = await authorize([readPermission]);
    if (!auth.ok) return auth.response;

    try {
      await connectDB();

      const activeOnly = new URL(request.url).searchParams.get("active") === "true";

      const [items, counts] = await Promise.all([
        model.find(activeOnly ? { isActive: true } : {}).sort({ name: 1 }).lean(),
        Employee.aggregate<{ _id: unknown; count: number }>([
          { $match: { [employeeField]: { $exists: true }, employmentStatus: { $ne: "Exited" } } },
          { $group: { _id: `$${employeeField}`, count: { $sum: 1 } } },
        ]),
      ]);

      const countById = new Map(counts.map((c) => [String(c._id), c.count]));

      return NextResponse.json({
        success: true,
        items: items.map((item) => ({
          ...item,
          employeeCount: countById.get(String(item._id)) ?? 0,
        })),
      });
    } catch (error) {
      console.error(`Get ${label} list error:`, error);
      return jsonError(`Failed to fetch ${label.toLowerCase()}s`, 500);
    }
  }

  async function POST(request: Request) {
    const auth = await authorize([managePermission]);
    if (!auth.ok) return auth.response;

    try {
      const { data, errors } = validateOrgUnitInput(await readJson(request), {
        partial: false,
      });
      if (Object.keys(errors).length > 0) {
        return jsonError("Please correct the highlighted fields", 400, errors);
      }

      await connectDB();

      const item = await model.create({
        name: data.name,
        ...(data.description ? { description: data.description } : {}),
      });

      return NextResponse.json(
        { success: true, message: `${label} created`, item },
        { status: 201 }
      );
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        return jsonError(`A ${label.toLowerCase()} with this name already exists`, 409, {
          name: "Name already in use",
        });
      }
      console.error(`Create ${label} error:`, error);
      return jsonError(`Failed to create ${label.toLowerCase()}`, 500);
    }
  }

  return { GET, POST };
}

export function createOrgUnitItemRoutes(config: OrgUnitConfig) {
  const { model, label, readPermission, managePermission } = config;

  async function GET(_request: Request, context: RouteContext) {
    const auth = await authorize([readPermission]);
    if (!auth.ok) return auth.response;

    try {
      const { id } = await context.params;
      if (!isValidObjectId(id)) return jsonError(`${label} not found`, 404);

      await connectDB();
      const item = await model.findById(id).lean();
      if (!item) return jsonError(`${label} not found`, 404);

      return NextResponse.json({ success: true, item });
    } catch (error) {
      console.error(`Get ${label} error:`, error);
      return jsonError(`Failed to fetch ${label.toLowerCase()}`, 500);
    }
  }

  // PUT: edit name/description, or { isActive: false } to deactivate.
  // There is no hard delete, because employees may still reference the record.
  async function PUT(request: Request, context: RouteContext) {
    const auth = await authorize([managePermission]);
    if (!auth.ok) return auth.response;

    try {
      const { id } = await context.params;
      if (!isValidObjectId(id)) return jsonError(`${label} not found`, 404);

      const { data, errors } = validateOrgUnitInput(await readJson(request), {
        partial: true,
      });
      if (Object.keys(errors).length > 0) {
        return jsonError("Please correct the highlighted fields", 400, errors);
      }

      const update = toMongoUpdate(data);
      if (Object.keys(update).length === 0) return jsonError("Nothing to update", 400);

      await connectDB();

      const item = await model
        .findByIdAndUpdate(id, update, { returnDocument: "after", runValidators: true })
        .lean();
      if (!item) return jsonError(`${label} not found`, 404);

      return NextResponse.json({ success: true, message: `${label} updated`, item });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        return jsonError(`A ${label.toLowerCase()} with this name already exists`, 409, {
          name: "Name already in use",
        });
      }
      console.error(`Update ${label} error:`, error);
      return jsonError(`Failed to update ${label.toLowerCase()}`, 500);
    }
  }

  return { GET, PUT };
}

export const departmentConfig: OrgUnitConfig = {
  model: Department as unknown as OrgUnitConfig["model"],
  label: "Department",
  employeeField: "department",
  readPermission: "department.read",
  managePermission: "department.manage",
};

export const designationConfig: OrgUnitConfig = {
  model: Designation as unknown as OrgUnitConfig["model"],
  label: "Designation",
  employeeField: "designation",
  readPermission: "designation.read",
  managePermission: "designation.manage",
};
