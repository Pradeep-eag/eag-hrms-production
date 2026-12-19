import mongoose, { Schema } from "mongoose";

const SuperAdminSessionSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    sessionId: {
      type: String,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    collection: "super_admin_sessions",
    timestamps: true,
    versionKey: false,
  }
);

// Expired records are cleaned up automatically.
// Login acquisition also checks expiresAt directly; it does not
// depend on the TTL cleanup process.
SuperAdminSessionSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

const SuperAdminSession =
  mongoose.models.SuperAdminSession ||
  mongoose.model("SuperAdminSession", SuperAdminSessionSchema);

export default SuperAdminSession;
