import { describe, expect, it } from "vitest";
import { leaveRequestEmail } from "@/lib/leave-email";

const base = {
  employeeName: "Priya Sharma",
  employeeCode: "EMP0007",
  leaveType: "Casual Leave",
  startDate: "2026-11-23",
  endDate: "2026-11-25",
  days: 3,
  reason: "Family function",
  reviewUrl: "http://localhost:3000/dashboard/leave",
};

describe("leaveRequestEmail", () => {
  it("has the request details and a review link", () => {
    const mail = leaveRequestEmail(base);
    expect(mail.subject).toBe("Leave request: Priya Sharma (Casual Leave, 3 working days)");
    expect(mail.text).toContain("EMP0007");
    expect(mail.text).toContain("Family function");
    expect(mail.text).toContain("http://localhost:3000/dashboard/leave");
    expect(mail.html).toContain('href="http://localhost:3000/dashboard/leave"');
  });

  it("says 1 working day for a single day", () => {
    expect(leaveRequestEmail({ ...base, endDate: base.startDate, days: 1 }).subject).toContain("1 working day)");
  });

  it("escapes user text in the HTML and keeps the subject on one line", () => {
    const mail = leaveRequestEmail({ ...base, employeeName: "Eve\r\nBcc: x@y.z", reason: "<script>alert(1)</script>" });
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("&lt;script&gt;");
    expect(mail.subject).not.toMatch(/[\r\n]/);
  });
});
