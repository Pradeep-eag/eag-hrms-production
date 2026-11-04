import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import User from "../src/models/User";

dotenv.config({ path: ".env.local" });

// Creates the first Super Admin account.
// Credentials come from .env.local so no password is stored in the code:
//   ADMIN_EMAIL=admin@eagsoftwares.com
//   ADMIN_PASSWORD=<a strong password>
//
// Run with:  npx tsx scripts/create-admin.ts

const MONGODB_URI = process.env.MONGODB_URI;
const ADMIN_EMAIL = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

if (!MONGODB_URI) {
  throw new Error("MONGODB_URI is not defined in .env.local");
}

if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD in .env.local");
}

if (ADMIN_PASSWORD.length < 10) {
  throw new Error("ADMIN_PASSWORD must be at least 10 characters");
}

async function createAdmin() {
  try {
    await mongoose.connect(MONGODB_URI!);

    if (await User.exists({ email: ADMIN_EMAIL })) {
      console.log("Super Admin already exists.");
      return;
    }

    await User.create({
      name: "Super Admin",
      email: ADMIN_EMAIL,
      password: await bcrypt.hash(ADMIN_PASSWORD!, 12),
      role: "SUPER_ADMIN",
      isActive: true,
    });

    console.log(`Super Admin created: ${ADMIN_EMAIL}`);
  } catch (error) {
    console.error("Error creating Super Admin:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

createAdmin();
