import { approvingManager } from "@/lib/leave-flow";
import { sendAfterResponse } from "@/lib/leave-notify";
import { managerChangeEmail } from "@/lib/leave-email";
import { appUrl, sendMail } from "@/lib/mailer";
import AttendanceCorrection from "@/models/AttendanceCorrection";
import Employee from "@/models/Employee";
import Leave from "@/models/Leave";

// When HR gives an employee a new reporting manager, everything still waiting
// for the old manager moves to the new one.
//
// Approvals are always looked up through the employee's *current* reporting
// manager (leave and attendance corrections follow the manager's team list), so
// the requests show up in the new manager's account, and leave the old one's, the
// moment the manager is saved. This helper finishes the job:
//   - open leave that no manager has decided yet is pointed at the right stage
//     (the new manager, or HR / Super Admin when the new manager cannot approve
//     or there is none), so it can never be stuck with nobody able to act;
//   - leave the old manager already approved stays with HR / Super Admin;
//   - the new manager gets an email listing what is now waiting for them.
export async function handleReportingManagerChange(employeeId: unknown, previousManager: unknown, newManager: unknown) {
  const same = String(previousManager ?? "") === String(newManager ?? "");
  if (same) return { leaves: 0, corrections: 0 };

  const manager = await approvingManager(employeeId, newManager);

  const moved = await Leave.updateMany(
    { employee: String(employeeId), status: "Pending", managerReviewedAt: { $exists: false } },
    { $set: { approvalStage: manager ? "MANAGER" : "HR" } }
  );
  const leaves = moved.matchedCount;
  const corrections = await AttendanceCorrection.countDocuments({ employee: String(employeeId), status: "Pending" });

  if (manager && leaves + corrections > 0) {
    const employee = await Employee.findById(employeeId).select("employeeId firstName lastName").lean();
    if (employee) {
      const mail = managerChangeEmail({
        newManagerName: manager.name,
        employeeName: `${employee.firstName} ${employee.lastName}`,
        employeeCode: employee.employeeId,
        leaves,
        corrections,
        reviewUrl: appUrl(leaves ? "/dashboard/leave" : "/dashboard/attendance"),
      });
      sendAfterResponse("Manager change notification", () => sendMail({ to: [manager.email], ...mail }));
    }
  }

  return { leaves, corrections };
}