import mongoose, { Schema, Model } from "mongoose";

// Failed login counter per email, used to lock an account for a while after
// too many wrong passwords. Stored in MongoDB so it works across servers.
export interface ILoginAttempt {
  email: string;
  count: number;
  lockedUntil?: Date;
  updatedAt: Date;
}

const LoginAttemptSchema = new Schema<ILoginAttempt>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    count: { type: Number, required: true, default: 0 },
    lockedUntil: { type: Date, required: false },
  },
  { timestamps: { createdAt: false, updatedAt: true } }
);

// MongoDB deletes old records automatically one day after the last attempt
LoginAttemptSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 });

const LoginAttempt: Model<ILoginAttempt> =
  mongoose.models.LoginAttempt ||
  mongoose.model<ILoginAttempt>("LoginAttempt", LoginAttemptSchema);

export default LoginAttempt;
