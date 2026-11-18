// Leave request email content (no database code, so it can be unit tested)
import { escapeHtml } from "@/lib/mailer";

export type LeaveEmailInput = {
  employeeName: string;
  employeeCode: string;
  leaveType: string;
  startDate: string; // "YYYY-MM-DD"
  endDate: string;
  days: number;
  reason: string;
  reviewUrl: string;
};

const formatDay = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export function leaveRequestEmail(l: LeaveEmailInput) {
  const range = l.startDate === l.endDate ? formatDay(l.startDate) : `${formatDay(l.startDate)} to ${formatDay(l.endDate)}`;
  const dayWord = `${l.days} working day${l.days === 1 ? "" : "s"}`;
  // Names and reasons are typed by users: strip line breaks from the subject
  const subject = `Leave request: ${l.employeeName} (${l.leaveType}, ${dayWord})`.replace(/[\r\n]+/g, " ");

  const rows: [string, string][] = [
    ["Employee", `${l.employeeName} (${l.employeeCode})`],
    ["Leave type", l.leaveType],
    ["Dates", range],
    ["Working days", String(l.days)],
    ["Reason", l.reason],
  ];

  const text = [
    `${l.employeeName} has applied for leave and it is waiting for your review.`,
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    `Review it in the HRMS: ${l.reviewUrl}`,
    "",
    "This is an automatic message from EAG Softwares HRMS.",
  ].join("\n");

  const html = `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f4f6f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
  <table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px">
    <tr><td style="background:#0f2547;color:#ffffff;padding:16px 24px;border-radius:8px 8px 0 0;font-weight:bold">EAG Softwares HRMS</td></tr>
    <tr><td style="padding:24px">
      <p style="margin:0 0 16px;font-size:15px"><strong>${escapeHtml(l.employeeName)}</strong> has applied for leave and it is waiting for your review.</p>
      <table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px">
        ${rows
          .map(
            ([k, v]) =>
              `<tr><td style="padding:6px 12px 6px 0;color:#64748b;vertical-align:top;white-space:nowrap">${escapeHtml(k)}</td><td style="padding:6px 0;white-space:pre-wrap">${escapeHtml(v)}</td></tr>`
          )
          .join("\n        ")}
      </table>
      <p style="margin:24px 0 0"><a href="${escapeHtml(l.reviewUrl)}" style="display:inline-block;background:#1e40af;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:6px;font-size:14px">Review the request</a></p>
    </td></tr>
    <tr><td style="padding:12px 24px;color:#94a3b8;font-size:12px;border-top:1px solid #e2e8f0">This is an automatic message from EAG Softwares HRMS.</td></tr>
  </table>
</body></html>`;

  return { subject, text, html };
}
