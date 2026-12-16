import { describe, expect, it } from "vitest";
import {
  canReadDocuments,
  canUploadDocuments,
  cleanFileName,
  detectFileType,
} from "@/lib/documents";
import { getPermissions, type Role } from "@/lib/permissions";
import type { SessionUser } from "@/lib/session";

const EMP_ID = "64b000000000000000000001";
const OTHER_ID = "64b000000000000000000002";

function userWith(role: Role, employeeId: string | null = EMP_ID): SessionUser {
  return {
    id: "u1",
    name: "Test",
    email: "t@example.com",
    role,
    employeeId,
    permissions: getPermissions(role),
  };
}

describe("document access", () => {
  it("lets HR and Super Admin read and upload for any employee", () => {
    for (const role of ["HR", "SUPER_ADMIN"] as const) {
      expect(canReadDocuments(userWith(role, null), OTHER_ID)).toBe(true);
      expect(canUploadDocuments(userWith(role, null), OTHER_ID)).toBe(true);
    }
  });

  it("limits employees and managers to their own documents", () => {
    for (const role of ["EMPLOYEE", "MANAGER"] as const) {
      expect(canReadDocuments(userWith(role), EMP_ID)).toBe(true);
      expect(canUploadDocuments(userWith(role), EMP_ID)).toBe(true);
      expect(canReadDocuments(userWith(role), OTHER_ID)).toBe(false);
      expect(canUploadDocuments(userWith(role), OTHER_ID)).toBe(false);
    }
  });

  it("gives no access when the login has no linked employee", () => {
    expect(canReadDocuments(userWith("EMPLOYEE", null), EMP_ID)).toBe(false);
  });
});

describe("detectFileType", () => {
  it("recognises PDF, JPEG and PNG by their bytes", () => {
    expect(detectFileType(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).toBe("application/pdf");
    expect(detectFileType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(
      detectFileType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    ).toBe("image/png");
  });

  it("rejects anything else, even with a misleading name", () => {
    expect(detectFileType(new TextEncoder().encode("<html><script>"))).toBeNull();
    expect(detectFileType(new Uint8Array([]))).toBeNull();
  });
});

describe("cleanFileName", () => {
  it("removes characters that could break headers or paths", () => {
    expect(cleanFileName('../evil"\r\nname.pdf')).toBe(".._evil___name.pdf");
    expect(cleanFileName("")).toBe("document");
  });
});
