import mongoose, { Schema, Model } from "mongoose";

// Portal-wide settings the Super Admin can change, one document per key
// (for example "holidayAccess"). Values are checked by lib/role-access.ts.
interface ISetting {
  _id: string; // the setting's key
  value: unknown;
  updatedBy?: mongoose.Types.ObjectId;
  updatedAt?: Date;
}

const SettingSchema = new Schema<ISetting>(
  {
    _id: { type: String, required: true },
    value: { type: Schema.Types.Mixed, required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: { createdAt: false, updatedAt: true }, versionKey: false }
);

const Setting: Model<ISetting> =
  mongoose.models.Setting || mongoose.model<ISetting>("Setting", SettingSchema);

export default Setting;
