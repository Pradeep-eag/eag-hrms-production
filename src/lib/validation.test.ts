import { describe, expect, it } from "vitest";
import { stripNulls, toMongoUpdate, validateEmployeeInput } from "@/lib/validation";

const valid = {
  firstName: "Asha",
  lastName: "Rao",
  email: "Asha.Rao@EAGSoftwares.com",
  phoneNumber: "+91 98765 43210",
  dateOfJoining: "2026-11-01",
  employmentType: "Full Time",
};

describe("validateEmployeeInput (create)", () => {
  it("accepts a valid employee and normalises the email", () => {
    const { data, errors } = validateEmployeeInput(valid, { partial: false });
    expect(errors).toEqual({});
    expect(data.email).toBe("asha.rao@eagsoftwares.com");
    expect(data.dateOfJoining).toBeInstanceOf(Date);
  });

  it("reports every missing or invalid required field", () => {
    const { errors } = validateEmployeeInput(
      { firstName: " ", email: "bad", phoneNumber: "1", employmentType: "Nope" },
      { partial: false }
    );
    expect(Object.keys(errors).sort()).toEqual(
      ["dateOfJoining", "email", "employmentType", "firstName", "lastName", "phoneNumber"].sort()
    );
  });

  it("rejects junk dates that new Date() would accept", () => {
    const { errors } = validateEmployeeInput({ ...valid, dateOfJoining: "1" }, { partial: false });
    expect(errors.dateOfJoining).toBeDefined();
  });

  it("rejects a date of birth in the future", () => {
    const { errors } = validateEmployeeInput(
      { ...valid, dateOfBirth: "2999-01-01" },
      { partial: false }
    );
    expect(errors.dateOfBirth).toBeDefined();
  });

  it("does not accept employment status on create", () => {
    const { data } = validateEmployeeInput({ ...valid, employmentStatus: "Exited" }, { partial: false });
    expect(data.employmentStatus).toBeUndefined();
  });

  it("rejects invalid references to other records", () => {
    const { errors } = validateEmployeeInput({ ...valid, department: "not-an-id" }, { partial: false });
    expect(errors.department).toBe("Invalid selection");
  });
});

describe("validateEmployeeInput (update)", () => {
  it("only returns the fields that were sent", () => {
    const { data, errors } = validateEmployeeInput({ workLocation: "Pune" }, { partial: true });
    expect(errors).toEqual({});
    expect(data).toEqual({ workLocation: "Pune" });
  });

  it("turns an empty optional field into null so it can be cleared", () => {
    const { data } = validateEmployeeInput({ address: "", department: "" }, { partial: true });
    expect(data).toEqual({ address: null, department: null });
  });
});

describe("toMongoUpdate", () => {
  it("splits values into $set and $unset and flattens nested fields", () => {
    expect(
      toMongoUpdate({
        firstName: "Asha",
        address: null,
        emergencyContact: { contactName: "Ravi", phoneNumber: null },
      })
    ).toEqual({
      $set: { firstName: "Asha", "emergencyContact.contactName": "Ravi" },
      $unset: { address: "", "emergencyContact.phoneNumber": "" },
    });
  });

  it("returns an empty object when there is nothing to change", () => {
    expect(toMongoUpdate({})).toEqual({});
  });
});

describe("stripNulls", () => {
  it("drops nulls, including inside nested objects, and keeps dates", () => {
    const date = new Date("2026-01-01");
    expect(
      stripNulls({ a: "x", b: null, d: date, nested: { c: null }, keep: { e: "y", f: null } })
    ).toEqual({ a: "x", d: date, keep: { e: "y" } });
  });
});
