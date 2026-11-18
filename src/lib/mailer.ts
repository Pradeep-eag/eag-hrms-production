import nodemailer, { type Transporter } from "nodemailer";

// Sends email over SMTP (Gmail, Outlook or a company mail server), configured
// in .env.local. Without SMTP_HOST nothing is sent: the email is written to the
// server log instead, so development and tests need no mail account.

export type Mail = { to: string[]; subject: string; text: string; html: string };

let transporter: Transporter | null = null;

function getTransporter() {
  if (!process.env.SMTP_HOST) return null;
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 465;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465, // 465 = TLS from the start; 587 upgrades with STARTTLS
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return transporter;
}

export function appUrl(path = "") {
  return `${(process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "")}${path}`;
}

// Never throws: a mail problem must not break the action that triggered it
export async function sendMail(mail: Mail): Promise<boolean> {
  if (mail.to.length === 0) return false;
  const transport = getTransporter();
  if (!transport) {
    console.info(`[email not sent: SMTP not configured] to=${mail.to.join(", ")} subject="${mail.subject}"\n${mail.text}`);
    return false;
  }
  try {
    await transport.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
    return true;
  } catch (error) {
    console.error("Email send failed:", mail.subject, error);
    return false;
  }
}

// For user-entered text placed inside email HTML
export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
