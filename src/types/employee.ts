
// Shape of an employee as returned by GET /api/employees/:id
export type EmployeeDetail = {
  _id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email?: string;
  phoneNumber?: string;
  // The fields below are omitted by the API when the viewer may not see them
  personalEmail?: string;
  gender?: string;
  dateOfBirth?: string;
  address?: string;
  presentAddress?: string;
  permanentAddress?: string;
  dateOfJoining?: string;
  employmentType?: string;
  employmentStatus: string;
  workLocation?: string;
  department?: { _id: string; name: string } | null;
  designation?: { _id: string; name: string } | null;
  reportingManager?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeId: string;
  } | null;
  emergencyContact?: {
    contactName?: string;
    relationship?: string;
    phoneNumber?: string;
    alternatePhoneNumber?: string;
  };
};
