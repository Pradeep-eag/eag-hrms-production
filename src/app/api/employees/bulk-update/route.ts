import { NextResponse } from "next/server";

import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isDuplicateKeyError, jsonError, readJson } from "@/lib/api";
import {
  BANK_KEYS,
  DETAIL_COLUMNS,
  MAX_DETAIL_ROWS,
  STRUCTURED_ADDRESS_KEYS,
  labelOf,
  type DetailKey,
  type DetailRow,
} from "@/lib/employee-sheet";
import { validateBank, type BankInput } from "@/lib/bank";
import { saveBank } from "@/lib/bank-store";
import BankAccount from "@/models/BankAccount";
import {
  applyLoginEmail,
  planLoginEmail,
  type LoginMove,
} from "@/lib/login-email";
import { handleReportingManagerChange } from "@/lib/manager-change";
import { toMongoUpdate, validateEmployeeInput } from "@/lib/validation";
import Department from "@/models/Department";
import Designation from "@/models/Designation";
import Employee from "@/models/Employee";

type Current = DetailRow & {
  _id: string;
  name: string;
};

type Change = {
  field: string;
  label: string;
  from: string;
  to: string;
};

type RowResult = {
  row: number;
  employeeId: string;
  name: string;
  status: "update" | "unchanged" | "error" | "updated";
  changes: Change[];
  message: string;
};

const iso = (date?: Date | null) =>
  date ? new Date(date).toISOString().slice(0, 10) : "";

const lower = (value: string) => value.trim().toLowerCase();

const ADDRESS_PATHS: Record<
  (typeof STRUCTURED_ADDRESS_KEYS)[number],
  string
> = {
  presentDoorNoFloor: "presentAddressDetails.doorNoFloor",
  presentMainCross: "presentAddressDetails.mainCross",
  presentLocalityLandmark: "presentAddressDetails.localityLandmark",
  presentCity: "presentAddressDetails.city",
  presentPinCode: "presentAddressDetails.pinCode",
  presentState: "presentAddressDetails.state",

  permanentDoorNoFloor: "permanentAddressDetails.doorNoFloor",
  permanentMainCross: "permanentAddressDetails.mainCross",
  permanentLocalityLandmark: "permanentAddressDetails.localityLandmark",
  permanentCity: "permanentAddressDetails.city",
  permanentPinCode: "permanentAddressDetails.pinCode",
  permanentState: "permanentAddressDetails.state",
};

async function requireAccess() {
  const auth = await authorize(["employee.update"]);

  if (!auth.ok) return auth;

  if (!auth.user.permissions.includes("employee.read.all")) {
    return {
      ok: false as const,
      response: jsonError(
        "You do not have permission to do this",
        403
      ),
    };
  }

  return auth;
}

async function currentDetails(
  filter: Record<string, unknown>
): Promise<Map<string, Current>> {
  const employees = await Employee.find(filter)
    .populate("department", "name")
    .populate("designation", "name")
    .populate("reportingManager", "employeeId")
    .sort({ employeeId: 1 })
    .limit(5000)
    .lean();

  const populatedName = (
    reference: unknown,
    key: "name" | "employeeId"
  ) =>
    (reference as Record<string, string> | null)?.[key] ?? "";

  const banks = new Map(
    (
      await BankAccount.find({
        employee: { $in: employees.map((employee) => employee._id) },
      }).lean()
    ).map((bank) => [String(bank.employee), bank])
  );

  return new Map(
    employees.map((employee) => {
      const bank = banks.get(String(employee._id));

      return [
        employee.employeeId,
        {
          _id: String(employee._id),
          name: `${employee.firstName} ${employee.lastName}`,
          employeeId: employee.employeeId,

          firstName: employee.firstName ?? "",
          lastName: employee.lastName ?? "",
          email: employee.email ?? "",
          phoneNumber: employee.phoneNumber ?? "",
          personalEmail: employee.personalEmail ?? "",
          gender: employee.gender ?? "",
          dateOfBirth: iso(employee.dateOfBirth),
          dateOfJoining: iso(employee.dateOfJoining),
          employmentType: employee.employmentType ?? "",
          department: populatedName(employee.department, "name"),
          designation: populatedName(employee.designation, "name"),
          reportingManager: populatedName(
            employee.reportingManager,
            "employeeId"
          ),
          workLocation: employee.workLocation ?? "",
          address: employee.address ?? "",

          presentDoorNoFloor:
            employee.presentAddressDetails?.doorNoFloor ?? "",
          presentMainCross:
            employee.presentAddressDetails?.mainCross ?? "",
          presentLocalityLandmark:
            employee.presentAddressDetails?.localityLandmark ?? "",
          presentCity: employee.presentAddressDetails?.city ?? "",
          presentPinCode: employee.presentAddressDetails?.pinCode ?? "",
          presentState: employee.presentAddressDetails?.state ?? "",

          permanentDoorNoFloor:
            employee.permanentAddressDetails?.doorNoFloor ?? "",
          permanentMainCross:
            employee.permanentAddressDetails?.mainCross ?? "",
          permanentLocalityLandmark:
            employee.permanentAddressDetails?.localityLandmark ?? "",
          permanentCity: employee.permanentAddressDetails?.city ?? "",
          permanentPinCode: employee.permanentAddressDetails?.pinCode ?? "",
          permanentState: employee.permanentAddressDetails?.state ?? "",

          emergencyName:
            employee.emergencyContact?.contactName ?? "",
          emergencyRelationship:
            employee.emergencyContact?.relationship ?? "",
          emergencyPhone:
            employee.emergencyContact?.phoneNumber ?? "",
          emergencyAltPhone:
            employee.emergencyContact?.alternatePhoneNumber ?? "",

          bankHolder: bank?.accountHolderName ?? "",
          bankName: bank?.bankName ?? "",
          bankAccount: bank?.accountNumber ?? "",
          bankIfsc: bank?.ifsc ?? "",
          bankBranch: bank?.branch ?? "",
          bankAccountType: bank?.accountType ?? "",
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

    const rows = [...(await currentDetails({})).values()].map(
      ({ _id, name, ...row }) => {
        void _id;
        void name;
        return row;
      }
    );

    return NextResponse.json(
      {
        success: true,
        columns: DETAIL_COLUMNS,
        rows,
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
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
    const body = (await readJson(request)) as {
      rows?: unknown;
      apply?: unknown;
    } | null;

    const rawRows = body?.rows;

    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      return jsonError("The file has no rows to update", 400);
    }

    if (rawRows.length > MAX_DETAIL_ROWS) {
      return jsonError(
        `At most ${MAX_DETAIL_ROWS} rows can be updated at once`,
        400
      );
    }

    const apply = body?.apply === true;

    const allowedKeys = new Set<string>(
      DETAIL_COLUMNS.map((column) => column.key)
    );

    const rows: DetailRow[] = rawRows.map((raw) => {
      const row: DetailRow = {};

      if (raw && typeof raw === "object") {
        for (const [key, value] of Object.entries(
          raw as Record<string, unknown>
        )) {
          if (
            allowedKeys.has(key) &&
            value !== null &&
            value !== undefined &&
            String(value).trim() !== ""
          ) {
            row[key as DetailKey] = String(value).trim();
          }
        }
      }

      return row;
    });

    await connectDB();

    const codes = rows.map((row) => row.employeeId ?? "");

    const managerCodes = rows
      .map((row) => row.reportingManager ?? "")
      .filter(Boolean);

    const [current, departments, designations, managers] =
      await Promise.all([
        currentDetails({
          employeeId: {
            $in: codes.filter(Boolean),
          },
        }),
        Department.find({})
          .select("name isActive")
          .lean(),
        Designation.find({})
          .select("name isActive")
          .lean(),
        Employee.find({
          employeeId: { $in: managerCodes },
        })
          .select("employeeId")
          .lean(),
      ]);

    const deptByName = new Map(
      departments.map((department) => [
        lower(department.name),
        {
          id: String(department._id),
          isActive: department.isActive !== false,
        },
      ])
    );

    const desigByName = new Map(
      designations.map((designation) => [
        lower(designation.name),
        {
          id: String(designation._id),
          isActive: designation.isActive !== false,
        },
      ])
    );

    const managerByCode = new Map(
      managers.map((manager) => [
        manager.employeeId,
        String(manager._id),
      ])
    );

    const seenCodes = new Map<string, number>();
    const seenEmails = new Map<string, number>();
    const results: RowResult[] = [];

    for (const [index, row] of rows.entries()) {
      const rowNo = index + 2;
      const code = row.employeeId ?? "";
      const employee = current.get(code);

      const result: RowResult = {
        row: rowNo,
        employeeId: code,
        name: employee?.name ?? "",
        status: "error",
        changes: [],
        message: "",
      };

      results.push(result);

      if (!code) {
        result.message = "Employee ID is missing";
        continue;
      }

      if (seenCodes.has(code)) {
        result.message =
          `Employee ID repeated (also on row ${seenCodes.get(code)})`;
        continue;
      }

      seenCodes.set(code, rowNo);

      if (!employee) {
        result.message = "No employee with this Employee ID";
        continue;
      }

      const input: Record<string, unknown> = {};
      const problems: string[] = [];

      for (const key of [
        "firstName",
        "lastName",
        "email",
        "phoneNumber",
        "personalEmail",
        "gender",
        "dateOfBirth",
        "dateOfJoining",
        "employmentType",
        "workLocation",
        "address",
      ] as const) {
        if (row[key] !== undefined) {
          input[key] = row[key];
        }
      }

      if (row.gender) {
        input.gender =
          row.gender.charAt(0).toUpperCase() +
          row.gender.slice(1).toLowerCase();
      }

      if (row.department !== undefined) {
        const key = lower(row.department);
        let department = deptByName.get(key);

        if (department?.isActive) {
          input.department = department.id;
        } else if (department) {
          problems.push(
            `Department "${row.department}" exists but is inactive`
          );
        } else if (!auth.user.permissions.includes("department.manage")) {
          problems.push(
            `Department "${row.department}" not found (department.manage permission required to create it)`
          );
        } else if (apply) {
          try {
            const created = await Department.create({
              name: row.department,
            });

            department = {
              id: String(created._id),
              isActive: true,
            };

            deptByName.set(key, department);
            input.department = department.id;
          } catch (error) {
            if (isDuplicateKeyError(error)) {
              const existing = await Department.findOne({
                name: row.department,
              })
                .select("name isActive")
                .lean();

              if (existing && existing.isActive !== false) {
                department = {
                  id: String(existing._id),
                  isActive: true,
                };

                deptByName.set(key, department);
                input.department = department.id;
              } else {
                problems.push(
                  `Could not create department "${row.department}"`
                );
              }
            } else {
              problems.push(
                `Could not create department "${row.department}"`
              );
              console.error("Bulk department creation error:", error);
            }
          }
        }
      }

      if (row.designation !== undefined) {
        const key = lower(row.designation);
        let designation = desigByName.get(key);

        if (designation?.isActive) {
          input.designation = designation.id;
        } else if (designation) {
          problems.push(
            `Designation "${row.designation}" exists but is inactive`
          );
        } else if (!auth.user.permissions.includes("designation.manage")) {
          problems.push(
            `Designation "${row.designation}" not found (designation.manage permission required to create it)`
          );
        } else if (apply) {
          try {
            const created = await Designation.create({
              name: row.designation,
            });

            designation = {
              id: String(created._id),
              isActive: true,
            };

            desigByName.set(key, designation);
            input.designation = designation.id;
          } catch (error) {
            if (isDuplicateKeyError(error)) {
              const existing = await Designation.findOne({
                name: row.designation,
              })
                .select("name isActive")
                .lean();

              if (existing && existing.isActive !== false) {
                designation = {
                  id: String(existing._id),
                  isActive: true,
                };

                desigByName.set(key, designation);
                input.designation = designation.id;
              } else {
                problems.push(
                  `Could not create designation "${row.designation}"`
                );
              }
            } else {
              problems.push(
                `Could not create designation "${row.designation}"`
              );
              console.error("Bulk designation creation error:", error);
            }
          }
        }
      }

      if (row.reportingManager !== undefined) {
        const id = managerByCode.get(row.reportingManager);

        if (!id) {
          problems.push(
            `Team manager "${row.reportingManager}" not found`
          );
        } else if (id === employee._id) {
          problems.push(
            "An employee cannot report to themselves"
          );
        } else {
          input.reportingManager = id;
        }
      }

      const contact: Record<string, string> = {};

      if (row.emergencyName !== undefined) {
        contact.contactName = row.emergencyName;
      }

      if (row.emergencyRelationship !== undefined) {
        contact.relationship = row.emergencyRelationship;
      }

      if (row.emergencyPhone !== undefined) {
        contact.phoneNumber = row.emergencyPhone;
      }

      if (row.emergencyAltPhone !== undefined) {
        contact.alternatePhoneNumber = row.emergencyAltPhone;
      }

      if (Object.keys(contact).length) {
        input.emergencyContact = contact;
      }

      const { data, errors } = validateEmployeeInput(input, {
        partial: true,
      });

      const blockedFields = new Set<string>();

      for (const [field, message] of Object.entries(errors)) {
        const emergencyFieldMap: Record<string, string> = {
          contactName: "emergencyName",
          relationship: "emergencyRelationship",
          phoneNumber: "emergencyPhone",
          alternatePhoneNumber: "emergencyAltPhone",
        };

        blockedFields.add(
          field.startsWith("emergencyContact.")
            ? emergencyFieldMap[field.split(".")[1]] ?? field
            : field
        );

        const label = field.startsWith("emergencyContact.")
          ? `emergency ${field.split(".")[1]}`
          : labelOf(field);

        problems.push(`${label}: ${message}`);
      }

      let bankData: BankInput | null = null;

      if (BANK_KEYS.some((key) => row[key] !== undefined)) {
        const pick = (key: (typeof BANK_KEYS)[number]) =>
          row[key] ?? employee[key] ?? "";

        const checked = validateBank({
          accountHolderName: pick("bankHolder"),
          bankName: pick("bankName"),
          accountNumber: pick("bankAccount"),
          ifsc: pick("bankIfsc"),
          branch: pick("bankBranch"),
          accountType: pick("bankAccountType"),
        });

        if (checked.error || !checked.data) {
          problems.push(`Bank details: ${checked.error}`);

          for (const key of BANK_KEYS) {
            blockedFields.add(key);
          }
        } else {
          bankData = checked.data;
        }
      }

      const bankValue: Partial<Record<DetailKey, string>> =
        bankData
          ? {
              bankHolder: bankData.accountHolderName,
              bankName: bankData.bankName,
              bankAccount: bankData.accountNumber,
              bankIfsc: bankData.ifsc,
              bankBranch: bankData.branch,
              bankAccountType: bankData.accountType,
            }
          : {};

      const employeeFieldKeys = new Set([
        "firstName",
        "lastName",
        "email",
        "phoneNumber",
        "personalEmail",
        "gender",
        "dateOfBirth",
        "dateOfJoining",
        "employmentType",
        "workLocation",
        "address",
        "department",
        "designation",
        "reportingManager",
        "emergencyName",
        "emergencyRelationship",
        "emergencyPhone",
        "emergencyAltPhone",
      ]);

      const emergencyFieldMap: Record<string, string> = {
        emergencyName: "contactName",
        emergencyRelationship: "relationship",
        emergencyPhone: "phoneNumber",
        emergencyAltPhone: "alternatePhoneNumber",
      };

      for (const column of DETAIL_COLUMNS) {
        const key = column.key;

        if (
          key === "employeeId" ||
          row[key] === undefined ||
          blockedFields.has(key)
        ) {
          continue;
        }

        if (
          BANK_KEYS.includes(key as (typeof BANK_KEYS)[number]) &&
          !bankData
        ) {
          continue;
        }

        if (employeeFieldKeys.has(key)) {
          let accepted = false;

          if (key.startsWith("emergency")) {
            const contactKey = emergencyFieldMap[key];

            accepted = Object.prototype.hasOwnProperty.call(
              data.emergencyContact ?? {},
              contactKey
            );
          } else if (key === "department") {
            const existing = deptByName.get(
              lower(row.department ?? "")
            );

            accepted = Boolean(
              existing?.isActive ||
                (!existing &&
                  auth.user.permissions.includes("department.manage") &&
                  apply)
            );
          } else if (key === "designation") {
            const existing = desigByName.get(
              lower(row.designation ?? "")
            );

            accepted = Boolean(
              existing?.isActive ||
                (!existing &&
                  auth.user.permissions.includes("designation.manage") &&
                  apply)
            );
          } else {
            accepted = Object.prototype.hasOwnProperty.call(data, key);
          }

          if (!accepted) continue;
        }

        let to = bankValue[key] ?? row[key]!;

        if (key === "email" || key === "personalEmail") {
          to = to.toLowerCase();
        }

        if (key === "gender") {
          to = String(input.gender ?? to);
        }

        const from = employee[key] ?? "";

        const same =
          key === "department" || key === "designation"
            ? lower(from) === lower(to)
            : from === to;

        if (!same) {
          result.changes.push({
            field: key,
            label: column.header,
            from,
            to,
          });
        }
      }

      if (data.email && data.email !== employee.email) {
        if (seenEmails.has(data.email)) {
          problems.push(
            `Official email repeated (also on row ${seenEmails.get(data.email)})`
          );

          blockedFields.add("email");
        }

        seenEmails.set(data.email, rowNo);

        if (
          await Employee.exists({
            email: data.email,
            _id: { $ne: employee._id },
          })
        ) {
          problems.push(
            "Official email is already used by another employee"
          );

          blockedFields.add("email");
        }
      }

      let move: LoginMove = null;

      if (data.email && !blockedFields.has("email")) {
        const plan = await planLoginEmail(
          auth.user,
          employee._id,
          data.email
        );

        if (plan.error) {
          problems.push(plan.error);
          blockedFields.add("email");
        } else {
          move = plan.move;
        }
      }

      if (blockedFields.has("email")) {
        result.changes = result.changes.filter(
          (change) => change.field !== "email"
        );
      }

      result.message = problems.join("; ");

      if (!result.changes.length) {
        result.status = problems.length ? "error" : "unchanged";

        if (!problems.length) {
          result.message = "Already up to date";
        }

        continue;
      }

      result.status = "update";

      if (move) {
        result.message = [
          result.message,
          "Their login email changes too (same password)",
        ]
          .filter(Boolean)
          .join("; ");
      }

      if (!apply) continue;

      const changed = new Set(
        result.changes.map((change) => change.field)
      );

      const subset: Record<string, unknown> = {};

      for (const [key, value] of Object.entries(data)) {
        if (key === "emergencyContact") {
          const emergencySubset: Record<string, unknown> = {};

          const map: Record<string, DetailKey> = {
            contactName: "emergencyName",
            relationship: "emergencyRelationship",
            phoneNumber: "emergencyPhone",
            alternatePhoneNumber: "emergencyAltPhone",
          };

          for (const [subKey, subValue] of Object.entries(
            value as Record<string, unknown>
          )) {
            if (changed.has(map[subKey])) {
              emergencySubset[subKey] = subValue;
            }
          }

          if (Object.keys(emergencySubset).length) {
            subset.emergencyContact = emergencySubset;
          }
        } else if (
          changed.has(key) &&
          !blockedFields.has(key)
        ) {
          subset[key] = value;
        }
      }

      const addressUpdates: Record<string, string> = {};

      for (const key of STRUCTURED_ADDRESS_KEYS) {
        if (changed.has(key) && row[key] !== undefined) {
          addressUpdates[ADDRESS_PATHS[key]] = row[key]!;
        }
      }

      try {
        const managerEdited =
          subset.reportingManager !== undefined;

        const before = managerEdited
          ? await Employee.findById(employee._id)
              .select("reportingManager")
              .lean()
          : null;

        if (Object.keys(subset).length) {
          await Employee.updateOne(
            { _id: employee._id },
            toMongoUpdate(subset),
            { runValidators: true }
          );
        }

        if (Object.keys(addressUpdates).length) {
          await Employee.updateOne(
            { _id: employee._id },
            { $set: addressUpdates },
            { runValidators: true }
          );
        }

        if (managerEdited) {
          try {
            await handleReportingManagerChange(
              employee._id,
              before?.reportingManager ?? null,
              subset.reportingManager
            );
          } catch (error) {
            console.error(
              "Reporting manager change follow-up error:",
              error
            );
          }
        }

        if (
          bankData &&
          BANK_KEYS.some((key) => changed.has(key))
        ) {
          await saveBank(auth.user, employee._id, bankData);
        }

        if (move) {
          try {
            await applyLoginEmail(move);
          } catch (error) {
            await Employee.updateOne(
              { _id: employee._id },
              { $set: { email: employee.email } }
            );

            throw error;
          }
        }

        result.status = "updated";
      } catch (error) {
        result.status = "error";

        result.message = isDuplicateKeyError(error)
          ? "Official email is already in use"
          : "Could not save this row";

        if (!isDuplicateKeyError(error)) {
          console.error("Bulk update row error:", error);
        }
      }
    }

    const count = (status: RowResult["status"]) =>
      results.filter((result) => result.status === status).length;

    return NextResponse.json({
      success: true,
      applied: apply,
      summary: {
        rows: results.length,
        update: count("update"),
        updated: count("updated"),
        unchanged: count("unchanged"),
        errors: count("error"),
      },
      results,
    });
  } catch (error) {
    console.error("Bulk update employees error:", error);
    return jsonError("Failed to process the file", 500);
  }
}