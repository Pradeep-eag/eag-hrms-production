import mongoose, { Schema, Document, Model } from "mongoose";

// Company holiday calendar (spec section 10)
export interface IHoliday extends Document {
  date: string; // "YYYY-MM-DD"
  name: string;
}

const HolidaySchema = new Schema<IHoliday>(
  {
    date: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
  },
  { timestamps: true }
);

const Holiday: Model<IHoliday> =
  mongoose.models.Holiday || mongoose.model<IHoliday>("Holiday", HolidaySchema);

export default Holiday;
