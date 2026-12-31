// Shape returned by GET /api/leaves
export type LeaveRequest = {
  _id: string;
  employee: {
    _id: string;
    employeeId: string;
    firstName: string;
    lastName: string;
  } | null;
  leaveType: {
    _id: string;
    name: string;
  } | null;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: string;
  remarks?: string;
  approvalStage?: "MANAGER" | "HR";
  awaiting?: string | null;
  managerRemarks?: string;
  canDecide?: boolean;
  createdAt: string;
};

export function formatLeaveAppliedAt(
  value: string | Date | null | undefined
): string {
  if (!value) return "Not available";

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) return "Not available";

  return (
    new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    }).format(date) + " IST"
  );
}