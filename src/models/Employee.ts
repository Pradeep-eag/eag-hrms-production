
import mongoose, { Schema, Document, Model } from "mongoose";

export type Gender = "Male" | "Female" | "Other";

export type EmploymentType =
  | "Full Time"
  | "Part Time"
  | "Intern"
  | "Contract";

export type EmploymentStatus =
  | "Active"
  | "On Notice Period"
  | "Exited";

export interface IAddressDetails {
  doorNoFloor?: string;
  mainCross?: string;
  localityLandmark?: string;
  city?: string;
  pinCode?: string;
  state?: string;
}

export interface IEmployee extends Document {
  employeeId: string;
  firstName: string;
  lastName: string;
  profilePhoto?: string;
  dateOfBirth?: Date;
  gender?: Gender;
  phoneNumber?: string;
  email?: string;
  personalEmail?: string;

  // Existing address field retained for backward compatibility
  address?: string;

  // Separate combined address fields
  presentAddress?: string;
  permanentAddress?: string;

  // Individually stored address components for safe partial updates
  presentAddressDetails?: IAddressDetails;
  permanentAddressDetails?: IAddressDetails;

  dateOfJoining?: Date;
  department?: mongoose.Types.ObjectId;
  designation?: mongoose.Types.ObjectId;
  reportingManager?: mongoose.Types.ObjectId;
  teamLead?: mongoose.Types.ObjectId;
  teamManager?: mongoose.Types.ObjectId;
  employmentType?: EmploymentType;
  employmentStatus: EmploymentStatus;
  workLocation?: string;

  emergencyContact?: {
    contactName: string;
    relationship: string;
    phoneNumber: string;
    alternatePhoneNumber?: string;
  };

  extendedDetails?: Record<string, string>;

  createdAt: Date;
  updatedAt: Date;
}

const AddressDetailsSchema = new Schema<IAddressDetails>(
  {
    doorNoFloor: { type: String, required: false, trim: true },
    mainCross: { type: String, required: false, trim: true },
    localityLandmark: { type: String, required: false, trim: true },
    city: { type: String, required: false, trim: true },
    pinCode: { type: String, required: false, trim: true },
    state: { type: String, required: false, trim: true },
  },
  { _id: false }
);

const EmployeeSchema = new Schema<IEmployee>(
  {
    employeeId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    firstName: {
      type: String,
      required: true,
      trim: true,
    },

    lastName: {
      type: String,
      required: true,
      trim: true,
    },

    profilePhoto: {
      type: String,
      required: false,
    },

    dateOfBirth: {
      type: Date,
      required: false,
    },

    gender: {
      type: String,
      enum: ["Male", "Female", "Other"],
      required: false,
    },

    phoneNumber: {
      type: String,
      required: false,
      lowercase: true,
      trim: true,
    },

    email: {
      type: String,
      required: false,
      lowercase: true,
      trim: true,
    },

    personalEmail: {
      type: String,
      required: false,
      lowercase: true,
      trim: true,
    },

    // Existing address field retained
    address: {
      type: String,
      required: false,
      trim: true,
    },

    // Separate combined address fields
    presentAddress: {
      type: String,
      required: false,
      trim: true,
    },

    permanentAddress: {
      type: String,
      required: false,
      trim: true,
    },

    // Structured components for safe partial address updates
    presentAddressDetails: {
      type: AddressDetailsSchema,
      required: false,
    },

    permanentAddressDetails: {
      type: AddressDetailsSchema,
      required: false,
    },

    dateOfJoining: {
      type: Date,
      required: false,
    },

    department: {
      type: Schema.Types.ObjectId,
      ref: "Department",
      required: false,
    },

    designation: {
      type: Schema.Types.ObjectId,
      ref: "Designation",
      required: false,
    },

    reportingManager: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: false,
    },

    teamLead: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: false,
    },

    teamManager: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: false,
    },

    employmentType: {
      type: String,
      enum: ["Full Time", "Part Time", "Intern", "Contract"],
      required: false,
    },

    employmentStatus: {
      type: String,
      enum: ["Active", "On Notice Period", "Exited"],
      default: "Active",
      required: true,
    },

    workLocation: {
      type: String,
      required: false,
      trim: true,
    },

    emergencyContact: {
      contactName: {
        type: String,
        required: false,
        trim: true,
      },
      relationship: {
        type: String,
        required: false,
        trim: true,
      },
      phoneNumber: {
        type: String,
        required: false,
        trim: true,
      },
      alternatePhoneNumber: {
        type: String,
        required: false,
        trim: true,
      },
    },

    extendedDetails: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for employee filters and team lookups
EmployeeSchema.index({ department: 1 });
EmployeeSchema.index({ designation: 1 });
EmployeeSchema.index({ reportingManager: 1 });
EmployeeSchema.index({ teamLead: 1 });
EmployeeSchema.index({ teamManager: 1 });
EmployeeSchema.index({ employmentStatus: 1, createdAt: -1 });

EmployeeSchema.index(
  { email: 1 },
  {
    unique: true,
    partialFilterExpression: { email: { $type: "string" } },
  }
);

const Employee: Model<IEmployee> =
  mongoose.models.Employee ||
  mongoose.model<IEmployee>("Employee", EmployeeSchema);

export default Employee;
