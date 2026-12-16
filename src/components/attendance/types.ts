import { formatTime } from "@/lib/attendance";

// Shapes returned by the attendance API
type EmployeeRef = { _id: string; employeeId: string; firstName: string; lastName: string } | null;

export type AttendanceRecord = {
  _id: string;
  employee: EmployeeRef;
  date: string;
  checkIn?: string;
  checkOut?: string;
  status: string;
};

export type CorrectionRequest = {
  _id: string;
  employee: EmployeeRef;
  date: string;
  requestedStatus?: string; // Present (default), Absent or Leave
  checkIn?: string;
  checkOut?: string;
  reason: string;
  requestedBy?: { _id: string; name: string } | null;
  status: string;
  reviewRemarks?: string;
};

// "Mark as Absent", or "In 09:30 AM · Out 06:00 PM"
export function describeChange(c: CorrectionRequest) {
  const status = c.requestedStatus ?? "Present";
  if (status !== "Present") return `Mark as ${status}`;
  return `In ${formatTime(c.checkIn)} · Out ${formatTime(c.checkOut)}`;
}
