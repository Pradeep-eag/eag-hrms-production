import mongoose, { Schema, Document, Model } from "mongoose";

export interface IPersonalHolidayEntry {
  date: string; // YYYY-MM-DD
  name: string;
}

export interface IPersonalHoliday extends Document {
  employee: mongoose.Types.ObjectId;
  holidays: IPersonalHolidayEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const PersonalHolidayEntrySchema = new Schema<IPersonalHolidayEntry>(
  {
    date: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
  },
  { _id: false }
);

const PersonalHolidaySchema = new Schema<IPersonalHoliday>(
  {
    employee: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      unique: true,
    },
    holidays: {
      type: [PersonalHolidayEntrySchema],
      default: [],
    },
  },
  { timestamps: true }
);

const PersonalHoliday: Model<IPersonalHoliday> =
  mongoose.models.PersonalHoliday ||
  mongoose.model<IPersonalHoliday>("PersonalHoliday", PersonalHolidaySchema);

export default PersonalHoliday;