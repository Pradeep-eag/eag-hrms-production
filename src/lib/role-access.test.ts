import { describe, expect, it } from "vitest";
import { getPermissions } from "@/lib/permissions";
import { applyHolidayAccess, readHolidayAccess, validateHolidayAccess } from "@/lib/role-access";

describe("holiday access setting", () => {
  const off = { MANAGER: false, TEAM_MANAGER: false };

  it("removes holiday.manage only from a role that is switched off", () => {
    expect(applyHolidayAccess("MANAGER", getPermissions("MANAGER"), off)).not.toContain("holiday.manage");
    expect(applyHolidayAccess("TEAM_MANAGER", getPermissions("TEAM_MANAGER"), off)).not.toContain("holiday.manage");
    expect(applyHolidayAccess("MANAGER", getPermissions("MANAGER"), { MANAGER: true, TEAM_MANAGER: false })).toContain("holiday.manage");
    expect(applyHolidayAccess("MANAGER", getPermissions("MANAGER"), off)).toContain("leave.review");
  });

  it("never affects HR or the Super Admin", () => {
    expect(applyHolidayAccess("HR", getPermissions("HR"), off)).toContain("holiday.manage");
    expect(applyHolidayAccess("SUPER_ADMIN", getPermissions("SUPER_ADMIN"), off)).toContain("holiday.manage");
  });

  it("allows HR and Super Admin to change settings", () => {
    expect(getPermissions("SUPER_ADMIN")).toContain("settings.manage");
    expect(getPermissions("HR")).toContain("settings.manage");

    for (const role of ["MANAGER", "TEAM_MANAGER", "EMPLOYEE"] as const) {
      expect(getPermissions(role)).not.toContain("settings.manage");
    }
  });

  it("gives HR and Super Admin identical permissions", () => {
    expect(getPermissions("HR")).toEqual(getPermissions("SUPER_ADMIN"));
  });

  it("defaults to on and checks submitted values", () => {
    expect(readHolidayAccess(undefined)).toEqual({ MANAGER: true, TEAM_MANAGER: true });
    expect(readHolidayAccess({ MANAGER: false })).toEqual({ MANAGER: false, TEAM_MANAGER: true });
    expect(validateHolidayAccess({ MANAGER: "no", TEAM_MANAGER: true }).error).toBeDefined();
    expect(validateHolidayAccess({ MANAGER: false, TEAM_MANAGER: true }).data).toEqual({ MANAGER: false, TEAM_MANAGER: true });
  });
});
