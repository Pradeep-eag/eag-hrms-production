import mongoose from "mongoose";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var mongoose: MongooseCache | undefined;
}

const cached = global.mongoose ?? {
  conn: null,
  promise: null,
};

global.mongoose = cached;

export async function connectDB() {
  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    // Checked here, not at import time, so `npm run build` works without secrets
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error("Please define MONGODB_URI in .env.local (see .env.example)");
    cached.promise = mongoose.connect(uri);
  }

  try {
    cached.conn = await cached.promise;
  } catch (error) {
    // Forget the failed attempt so the next request tries again
    // (otherwise one network blip breaks the app until restart)
    cached.promise = null;
    throw error;
  }

  return cached.conn;
}