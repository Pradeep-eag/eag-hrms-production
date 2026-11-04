import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error("Please define JWT_SECRET in .env.local");
}

// Hash a password before storing it in MongoDB
export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

// Compare a login password with the stored hash
export async function comparePassword(
  password: string,
  hashedPassword: string
) {
  return bcrypt.compare(password, hashedPassword);
}

// Create a JWT token
export function createToken(payload: {
  userId: string;
  role: string;
}) {
  return jwt.sign(payload, JWT_SECRET!, {
    expiresIn: "1d",
  });
}

// Verify a JWT token
export function verifyToken(token: string) {
  try {
    return jwt.verify(token, JWT_SECRET!);
  } catch {
    return null;
  }
}