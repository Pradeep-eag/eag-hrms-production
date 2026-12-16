import mongoose, { Schema, Document, Model } from "mongoose";

export interface IDesignation extends Document {
  name: string;
  description?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DesignationSchema = new Schema<IDesignation>(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    description: {
      type: String,
      required: false,
      trim: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

const Designation: Model<IDesignation> =
  mongoose.models.Designation ||
  mongoose.model<IDesignation>("Designation", DesignationSchema);

export default Designation;