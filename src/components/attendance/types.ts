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
  checkIn: string;
  checkOut?: string;
  reason: string;
  status: string;
  reviewRemarks?: string;
};
