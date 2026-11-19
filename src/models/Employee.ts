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
  address?: string;

  dateOfJoining?: Date;
  department?: mongoose.Types.ObjectId;
  designation?: mongoose.Types.ObjectId;
  reportingManager?: mongoose.Types.ObjectId;
  employmentType?: EmploymentType;
  employmentStatus: EmploymentStatus;
  workLocation?: string;

  emergencyContact?: {
    contactName: string;
    relationship: string;
    phoneNumber: string;
    alternatePhoneNumber?: string;
  };

  createdAt: Date;
  updatedAt: Date;
}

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

    address: {
      type: String,
      required: false,
      trim: true,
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
  },
  {
    timestamps: true,
  }
);

// Indexes for the filters used on the employee list and for manager team lookups
EmployeeSchema.index({ department: 1 });
EmployeeSchema.index({ designation: 1 });
EmployeeSchema.index({ reportingManager: 1 });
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