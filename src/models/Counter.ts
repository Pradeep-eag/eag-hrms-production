import mongoose, { Schema, Model } from "mongoose";

// Atomic counters for human-readable IDs like EMP0001.
// Using `countDocuments() + 1` breaks when two employees are added at the same
// time or when a record is ever removed; `$inc` on one document cannot collide.

interface ICounter {
  _id: string;
  seq: number;
}

const CounterSchema = new Schema<ICounter>(
  {
    _id: { type: String, required: true },
    seq: { type: Number, required: true, default: 0 },
  },
  { versionKey: false }
);

const Counter: Model<ICounter> =
  mongoose.models.Counter || mongoose.model<ICounter>("Counter", CounterSchema);

export default Counter;
