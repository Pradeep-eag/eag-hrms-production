import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isDuplicateKeyError, jsonError, readJson } from "@/lib/api";
import { BANK_KEYS, DETAIL_COLUMNS, MAX_DETAIL_ROWS, labelOf, type DetailKey, type DetailRow } from "@/lib/employee-sheet";
import { validateBank, type BankInput } from "@/lib/bank";
import { saveBank } from "@/lib/bank-store";
import BankAccount from "@/models/BankAccount";
import { applyLoginEmail, planLoginEmail, type LoginMove } from "@/lib/login-email";
import { handleReportingManagerChange } from "@/lib/manager-change";
import { toMongoUpdate, validateEmployeeInput } from "@/lib/validation";
import Department from "@/models/Department";
import Designation from "@/models/Designation";
import Employee from "@/models/Employee";

// Bulk update of employee details from a spreadsheet (HR / Super Admin).
//   GET  → every employee's current details, to download as the starting file
//   POST { rows, apply: false } → preview: what would change, row by row
//   POST { rows, apply: true }  → checks everything again, then saves
// Rows are matched by Employee ID. Empty cells are left out by the browser,
// so they never change anything. Employment status is not included: exits go
// through the exit process.

type Current = DetailRow & { _id: string; name: string };
type Change = { field: string; label: string; from: string; to: string };
type RowResult = {
  row: number; // the spreadsheet row number (row 1 is the headings)
  employeeId: string;
  name: string;
  status: "update" | "unchanged" | "error" | "updated";
  changes: Change[];
  message: string;
};

const iso = (d?: Date | null) => (d ? new Date(d).toISOString().slice(0, 10) : "");
const lower = (s: string) => s.trim().toLowerCase();

async function requireAccess() {
  const auth = await authorize(["employee.update"]);
  if (!auth.ok) return auth;
  if (!auth.user.permissions.includes("employee.read.all")) {
    return { ok: false as const, response: jsonError("You do not have permission to do this", 403) };
  }
  return auth;
}

// Current details, flattened to spreadsheet columns
async function currentDetails(filter: Record<string, unknown>): Promise<Map<string, Current>> {
  const employees = await Employee.find(filter)
    .populate("department", "name")
    .populate("designation", "name")
    .populate("reportingManager", "employeeId")
    .sort({ employeeId: 1 })
    .limit(5000)
    .lean();
  const name = (ref: unknown, key: "name" | "employeeId") => (ref as Record<string, string> | null)?.[key] ?? "";
  const banks = new Map(
    (await BankAccount.find({ employee: { $in: employees.map((e) => e._id) } }).lean()).map((b) => [String(b.employee), b])
  );
  return new Map(
    employees.map((e) => {
      const bank = banks.get(String(e._id));
      return [
      e.employeeId,
      {
        bankHolder: bank?.accountHolderName ?? "",
        bankName: bank?.bankName ?? "",
        bankAccount: bank?.accountNumber ?? "",
        bankIfsc: bank?.ifsc ?? "",
        bankBranch: bank?.branch ?? "",
        bankAccountType: bank?.accountType ?? "",
        _id: String(e._id),
        name: `${e.firstName} ${e.lastName}`,
        employeeId: e.employeeId,
        firstName: e.firstName ?? "",
        lastName: e.lastName ?? "",
        email: e.email ?? "",
        phoneNumber: e.phoneNumber ?? "",
        personalEmail: e.personalEmail ?? "",
        gender: e.gender ?? "",
        dateOfBirth: iso(e.dateOfBirth),
        dateOfJoining: iso(e.dateOfJoining),
        employmentType: e.employmentType ?? "",
        department: name(e.department, "name"),
        designation: name(e.designation, "name"),
        reportingManager: name(e.reportingManager, "employeeId"),
        workLocation: e.workLocation ?? "",
        address: e.address ?? "",
        emergencyName: e.emergencyContact?.contactName ?? "",
        emergencyRelationship: e.emergencyContact?.relationship ?? "",
        emergencyPhone: e.emergencyContact?.phoneNumber ?? "",
        emergencyAltPhone: e.emergencyContact?.alternatePhoneNumber ?? "",
      },
    ];
    })
  );
}

export async function GET() {
  const auth = await requireAccess();
  if (!auth.ok) return auth.response;
  try {
    await connectDB();
    const rows = [...(await currentDetails({})).values()].map(({ _id, name, ...row }) => {
      void _id;
      void name;
      return row;
    });
    return NextResponse.json(
      { success: true, columns: DETAIL_COLUMNS, rows },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("Export employee details error:", error);
    return jsonError("Failed to export employee details", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireAccess();
  if (!auth.ok) return auth.response;

  try {
    const body = (await readJson(request)) as { rows?: unknown; apply?: unknown } | null;
    const rawRows = body?.rows;
    if (!Array.isArray(rawRows) || rawRows.length === 0) return jsonError("The file has no rows to update", 400);
    if (rawRows.length > MAX_DETAIL_ROWS) return jsonError(`At most ${MAX_DETAIL_ROWS} rows can be updated at once`, 400);
    const apply = body?.apply === true;

    // Only known columns, as trimmed text
    const keys = new Set<string>(DETAIL_COLUMNS.map((c) => c.key));
    const rows: DetailRow[] = rawRows.map((r) => {
      const row: DetailRow = {};
      if (r && typeof r === "object") {
        for (const [k, v] of Object.entries(r as Record<string, unknown>)) {
          if (keys.has(k) && v !== null && v !== undefined && String(v).trim() !== "") row[k as DetailKey] = String(v).trim();
        }
      }
      return row;
    });

    await connectDB();
    const codes = rows.map((r) => r.employeeId ?? "");
    const managerCodes = rows.map((r) => r.reportingManager ?? "").filter(Boolean);
    const [current, departments, designations, managers] = await Promise.all([
      currentDetails({ employeeId: { $in: codes.filter(Boolean) } }),
      Department.find({ isActive: true }).select("name").lean(),
      Designation.find({ isActive: true }).select("name").lean(),
      Employee.find({ employeeId: { $in: managerCodes } }).select("employeeId").lean(),
    ]);
    const deptByName = new Map(departments.map((d) => [lower(d.name), String(d._id)]));
    const desigByName = new Map(designations.map((d) => [lower(d.name), String(d._id)]));
    const managerByCode = new Map(managers.map((m) => [m.employeeId, String(m._id)]));

    const seenCodes = new Map<string, number>();
    const seenEmails = new Map<string, number>();
    const results: RowResult[] = [];

    for (const [i, row] of rows.entries()) {
      const rowNo = i + 2;
      const code = row.employeeId ?? "";
      const emp = current.get(code);
      const result: RowResult = { row: rowNo, employeeId: code, name: emp?.name ?? "", status: "error", changes: [], message: "" };
      results.push(result);

      if (!code) { result.message = "Employee ID is missing"; continue; }
      if (seenCodes.has(code)) { result.message = `Employee ID repeated (also on row ${seenCodes.get(code)})`; continue; }
      seenCodes.set(code, rowNo);
      if (!emp) { result.message = "No employee with this Employee ID"; continue; }

      // Spreadsheet values → the same input the edit form sends
      const input: Record<string, unknown> = {};
      const problems: string[] = [];
      for (const key of ["firstName", "lastName", "email", "phoneNumber", "personalEmail", "gender", "dateOfBirth", "dateOfJoining", "employmentType", "workLocation", "address"] as const) {
        if (row[key] !== undefined) input[key] = row[key];
      }
      if (row.gender) input.gender = row.gender.charAt(0).toUpperCase() + row.gender.slice(1).toLowerCase();
      if (row.department !== undefined) {
        const id = deptByName.get(lower(row.department));
        if (id) input.department = id; else problems.push(`Department "${row.department}" not found`);
      }
      if (row.designation !== undefined) {
        const id = desigByName.get(lower(row.designation));
        if (id) input.designation = id; else problems.push(`Designation "${row.designation}" not found`);
      }
      if (row.reportingManager !== undefined) {
        const id = managerByCode.get(row.reportingManager);
        if (!id) problems.push(`Team manager "${row.reportingManager}" not found`);
        else if (id === emp._id) problems.push("An employee cannot report to themselves");
        else input.reportingManager = id;
      }
      const contact: Record<string, string> = {};
      if (row.emergencyName !== undefined) contact.contactName = row.emergencyName;
      if (row.emergencyRelationship !== undefined) contact.relationship = row.emergencyRelationship;
      if (row.emergencyPhone !== undefined) contact.phoneNumber = row.emergencyPhone;
      if (row.emergencyAltPhone !== undefined) contact.alternatePhoneNumber = row.emergencyAltPhone;
      if (Object.keys(contact).length) input.emergencyContact = contact;

      const { data, errors } = validateEmployeeInput(input, { partial: true });
      for (const [field, msg] of Object.entries(errors)) {
        const key = field.startsWith("emergencyContact.") ? `emergency ${field.split(".")[1]}` : labelOf(field);
        problems.push(`${key}: ${msg}`);
      }

      // Bank columns: cells left empty keep the current bank values, then the
      // whole account is checked with the same rules as the Bank Details form
      let bankData: BankInput | null = null;
      if (BANK_KEYS.some((k) => row[k] !== undefined)) {
        const pick = (k: (typeof BANK_KEYS)[number]) => row[k] ?? emp[k] ?? "";
        const checked = validateBank({
          accountHolderName: pick("bankHolder"),
          bankName: pick("bankName"),
          accountNumber: pick("bankAccount"),
          ifsc: pick("bankIfsc"),
          branch: pick("bankBranch"),
          accountType: pick("bankAccountType"),
        });
        if (checked.error || !checked.data) problems.push(`Bank details: ${checked.error}`);
        else bankData = checked.data;
      }
      const bankValue: Partial<Record<DetailKey, string>> = bankData
        ? { bankHolder: bankData.accountHolderName, bankName: bankData.bankName, bankAccount: bankData.accountNumber, bankIfsc: bankData.ifsc, bankBranch: bankData.branch, bankAccountType: bankData.accountType }
        : {};

      // What actually changes (compared as spreadsheet text)
      for (const col of DETAIL_COLUMNS) {
        if (col.key === "employeeId" || row[col.key] === undefined) continue;
        let to = bankValue[col.key] ?? (row[col.key] as string);
        if (col.key === "email" || col.key === "personalEmail") to = to.toLowerCase();
        if (col.key === "gender") to = String(input.gender ?? to);
        const from = emp[col.key] ?? "";
        const same = col.key === "department" || col.key === "designation" ? lower(from) === lower(to) : from === to;
        if (!same) result.changes.push({ field: col.key, label: col.header, from, to });
      }

      if (data.email && data.email !== emp.email) {
        if (seenEmails.has(data.email)) problems.push(`Official email repeated (also on row ${seenEmails.get(data.email)})`);
        seenEmails.set(data.email, rowNo);
        if (await Employee.exists({ email: data.email, _id: { $ne: emp._id } })) {
          problems.push("Official email is already used by another employee");
        }
      }
      let move: LoginMove = null;
      if (data.email && !problems.length) {
        const plan = await planLoginEmail(auth.user, emp._id, data.email);
        if (plan.error) problems.push(plan.error);
        move = plan.move;
      }

      if (problems.length) { result.message = problems.join("; "); continue; }
      if (!result.changes.length) { result.status = "unchanged"; result.message = "Already up to date"; continue; }

      result.status = "update";
      result.message = move ? "Their login email changes too (same password)" : "";
      if (!apply) continue;

      // Only the changed fields are written
      const changed = new Set(result.changes.map((c) => c.field));
      const subset: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(data)) {
        if (k === "emergencyContact") {
          const ec: Record<string, unknown> = {};
          const map: Record<string, DetailKey> = { contactName: "emergencyName", relationship: "emergencyRelationship", phoneNumber: "emergencyPhone", alternatePhoneNumber: "emergencyAltPhone" };
          for (const [sub, val] of Object.entries(v as Record<string, unknown>)) if (changed.has(map[sub])) ec[sub] = val;
          if (Object.keys(ec).length) subset.emergencyContact = ec;
        } else if (changed.has(k)) subset[k] = v;
      }
      try {
        const managerEdited = subset.reportingManager !== undefined;
        const before = managerEdited ? await Employee.findById(emp._id).select("reportingManager").lean() : null;
        if (Object.keys(subset).length) {
          await Employee.updateOne({ _id: emp._id }, toMongoUpdate(subset), { runValidators: true });
        }
        // A new reporting manager takes over everything still waiting for approval
        if (managerEdited) {
          try {
            await handleReportingManagerChange(emp._id, before?.reportingManager ?? null, subset.reportingManager);
          } catch (error) {
            console.error("Reporting manager change follow-up error:", error);
          }
        }
        // HR's bulk entry counts as verified (except for their own account)
        if (bankData && BANK_KEYS.some((k) => changed.has(k))) await saveBank(auth.user, emp._id, bankData);
        if (move) {
          try {
            await applyLoginEmail(move);
          } catch (error) {
            await Employee.updateOne({ _id: emp._id }, { $set: { email: emp.email } });
            throw error;
          }
        }
        result.status = "updated";
      } catch (error) {
        result.status = "error";
        result.message = isDuplicateKeyError(error) ? "Official email is already in use" : "Could not save this row";
        if (!isDuplicateKeyError(error)) console.error("Bulk update row error:", error);
      }
    }

    const count = (s: RowResult["status"]) => results.filter((r) => r.status === s).length;
    return NextResponse.json({
      success: true,
      applied: apply,
      summary: { rows: results.length, update: count("update"), updated: count("updated"), unchanged: count("unchanged"), errors: count("error") },
      results,
    });
  } catch (error) {
    console.error("Bulk update employees error:", error);
    return jsonError("Failed to process the file", 500);
  }
}