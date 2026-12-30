import { describe, expect, it } from "vitest";
import { approvalStageOf, awaitingLabel, leaveReviewAccess, rejectionReasonError } from "@/lib/leave";
import { leaveDecisionEmail, leaveRequestEmail, managerChangeEmail } from "@/lib/leave-email";

// Employee E reports to manager M. HR is a final reviewer; X is another manager.
const E = "emp-E";
const M = "emp-M";
const manager = { employeeId: M, canReviewLeave: true, isFinalReviewer: false };
const otherManager = { employeeId: "emp-X", canReviewLeave: true, isFinalReviewer: false };
const hr = { employeeId: "emp-HR", canReviewLeave: true, isFinalReviewer: true };
const employee = { employeeId: E, canReviewLeave: false, isFinalReviewer: false };

const check = (stage: "MANAGER" | "HR", user: typeof hr, reportingManagerId: string | null = M) =>
  leaveReviewAccess({ stage, leaveEmployeeId: E, reportingManagerId, user });

describe("first step: only the reporting manager decides", () => {
  it("lets the employee's reporting manager decide", () => {
    expect(check("MANAGER", manager).allowed).toBe(true);
  });

  it("does not let HR or the Super Admin decide at the manager step", () => {
    const result = check("MANAGER", hr);
    expect(result.allowed).toBe(false);
  });

  it("does not let another manager decide", () => {
    expect(check("MANAGER", otherManager).allowed).toBe(false);
  });

  it("does not let an employee without review permission decide", () => {
    expect(check("MANAGER", employee).allowed).toBe(false);
  });

  it("does not let anyone review their own leave, even a manager", () => {
    const result = leaveReviewAccess({
      stage: "MANAGER",
      leaveEmployeeId: M,
      reportingManagerId: M,
      user: manager,
    });
    expect(result).toEqual({ allowed: false, message: "You cannot review your own leave request" });
  });

  it("nobody decides at the manager step when the employee has no manager", () => {
    expect(check("MANAGER", manager, null).allowed).toBe(false);
  });
});

describe("second step: HR and Super Admin give the final approval", () => {
  it("lets HR / Super Admin decide", () => {
    expect(check("HR", hr).allowed).toBe(true);
  });

  it("no longer lets the manager decide", () => {
    expect(check("HR", manager).allowed).toBe(false);
  });

  it("does not let HR approve their own leave", () => {
    const result = leaveReviewAccess({ stage: "HR", leaveEmployeeId: "emp-HR", reportingManagerId: M, user: hr });
    expect(result.allowed).toBe(false);
  });
});

describe("when HR changes the reporting manager", () => {
  it("the old manager loses the request and the new one gets it, with no data moved", () => {
    const oldManager = check("MANAGER", manager, M);
    const afterChange = check("MANAGER", otherManager, "emp-X");
    const oldAfterChange = check("MANAGER", manager, "emp-X");
    expect(oldManager.allowed).toBe(true);
    expect(afterChange.allowed).toBe(true);
    expect(oldAfterChange.allowed).toBe(false);
  });
});

describe("approval stage", () => {
  it("treats leave saved before two-step approval as waiting for the manager", () => {
    expect(approvalStageOf({})).toBe("MANAGER");
    expect(approvalStageOf({ approvalStage: null })).toBe("MANAGER");
    expect(approvalStageOf({ approvalStage: "HR" })).toBe("HR");
  });

  it("labels only open requests", () => {
    expect(awaitingLabel("Pending", "MANAGER")).toBe("Awaiting manager");
    expect(awaitingLabel("Pending", "HR")).toBe("Awaiting HR / Admin");
    expect(awaitingLabel("Approved", "HR")).toBeNull();
    expect(awaitingLabel("Rejected", "MANAGER")).toBeNull();
  });
});

describe("rejection reason", () => {
  it("is required to reject, at any step", () => {
    expect(rejectionReasonError("reject", "")).not.toBeNull();
    expect(rejectionReasonError("reject", "   ")).not.toBeNull();
    expect(rejectionReasonError("reject", "Project deadline that week")).toBeNull();
  });

  it("is optional to approve", () => {
    expect(rejectionReasonError("approve", "")).toBeNull();
  });
});

describe("emails", () => {
  const base = {
    employeeName: "Priya Sharma",
    employeeCode: "EMP0007",
    leaveType: "Earned Leave",
    startDate: "2026-11-23",
    endDate: "2026-11-25",
    days: 3,
    reason: "Family function",
    reviewUrl: "http://localhost:3000/dashboard/leave",
  };

  it("tells HR the manager already approved", () => {
    const mail = leaveRequestEmail({ ...base, stage: "HR", managerName: "Ravi Kumar", managerRemarks: "Fine by me" });
    expect(mail.subject).toContain("awaiting final approval");
    expect(mail.text).toContain("approved by their manager");
    expect(mail.text).toContain("Ravi Kumar");
    expect(mail.text).toContain("Fine by me");
  });

  it("tells the employee the reason when rejected", () => {
    const mail = leaveDecisionEmail({
      ...base,
      decision: "Rejected",
      decidedBy: "Ravi Kumar",
      decidedByRole: "manager",
      remarks: "Release week, please pick another date",
      leaveUrl: "http://localhost:3000/dashboard/leave",
    });
    expect(mail.subject).toContain("rejected");
    expect(mail.text).toContain("Release week, please pick another date");
    expect(mail.text).toContain("not been forwarded");
  });

  it("escapes user text in the rejection email", () => {
    const mail = leaveDecisionEmail({
      ...base,
      decision: "Rejected",
      decidedBy: "Ravi",
      decidedByRole: "manager",
      remarks: "<script>alert(1)</script>",
      leaveUrl: "http://localhost:3000/dashboard/leave",
    });
    expect(mail.html).not.toContain("<script>");
  });

  it("tells the new manager what moved to them", () => {
    const mail = managerChangeEmail({
      newManagerName: "Ravi Kumar",
      employeeName: "Priya Sharma",
      employeeCode: "EMP0007",
      leaves: 2,
      corrections: 1,
      reviewUrl: "http://localhost:3000/dashboard/leave",
    });
    expect(mail.subject).toContain("Priya Sharma now reports to you");
    expect(mail.text).toContain("2 leave requests");
    expect(mail.text).toContain("1 attendance correction request");
  });
});