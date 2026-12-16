// Shape returned by GET /api/leaves
export type LeaveRequest = {
  _id: string;
  employee: { _id: string; employeeId: string; firstName: string; lastName: string } | null;
  leaveType: { _id: string; name: string } | null;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: string;
  remarks?: string;
  createdAt: string;
};
