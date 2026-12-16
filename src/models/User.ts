import mongoose, { Schema, Document, Model } from "mongoose";
import { ROLES, type Role } from "@/lib/permissions";

// The roles come from lib/permissions.ts so a new role only has to be added there
export type UserRole = Role;

export interface IUser extends Document {
  employeeId?: mongoose.Types.ObjectId;
  name: string;
  email: string;
  password: string;
  role: UserRole;
  isActive: boolean;
  // Increased on logout; tokens carrying an older number stop working
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: false,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      select: false,
    },

    role: {
      type: String,
      enum: ROLES,
      default: "EMPLOYEE",
      required: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    tokenVersion: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

const User: Model<IUser> =
  mongoose.models.User ||
  mongoose.model<IUser>("User", UserSchema);

export default User;