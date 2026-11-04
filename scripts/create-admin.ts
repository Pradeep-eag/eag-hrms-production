import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import User from "../src/models/User";

dotenv.config({ path: ".env.local" });

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  throw new Error("MONGODB_URI is not defined in .env.local");
}

async function createAdmin() {
  try {
    await mongoose.connect(MONGODB_URI!);

    const email = "admin@eagsoftwares.com";
    const password = "Admin@12345";

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      console.log("Super Admin already exists.");
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
      name: "Super Admin",
      email,
      password: hashedPassword,
      role: "SUPER_ADMIN",
      isActive: true,
    });

    console.log("Super Admin created successfully.");
    console.log("Email:", email);
    console.log("Password:", password);
  } catch (error) {
    console.error("Error creating Super Admin:", error);
  } finally {
    await mongoose.disconnect();
  }
}

createAdmin();