import { randomInt } from "node:crypto";

// Readable one-time password given to a new user or after a reset, e.g.
// "Hrms-k7mq-4829". Letters and digits both appear, so it passes checkNewPassword.
export function generateTempPassword() {
  const letters = "abcdefghjkmnpqrstuvwxyz"; // no i, l, o: easy to misread
  const pick = (chars: string, n: number) =>
    Array.from({ length: n }, () => chars[randomInt(chars.length)]).join("");
  return `Hrms-${pick(letters, 4)}-${pick("23456789", 4)}`;
}
