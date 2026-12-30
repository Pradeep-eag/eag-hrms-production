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
  // Second step: the manager has already approved and HR / Super Admin decide next
  stage?: "MANAGER" | "HR";
  managerName?: string;
  managerRemarks?: string;
};

const formatDay = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

const oneLine = (value: string) => value.replace(/[\r\n]+/g, " ");

// The shared look of every HRMS email
function shell(introHtml: string, rows: [string, string][], button?: { label: string; url: string }) {
  return `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f4f6f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
  <table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px">
    <tr><td style="background:#0f2547;color:#ffffff;padding:16px 24px;border-radius:8px 8px 0 0;font-weight:bold">EAG Softwares HRMS</td></tr>
    <tr><td style="padding:24px">
      <p style="margin:0 0 16px;font-size:15px">${introHtml}</p>
      <table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px">
        ${rows
          .map(
            ([k, v]) =>
              `<tr><td style="padding:6px 12px 6px 0;color:#64748b;vertical-align:top;white-space:nowrap">${escapeHtml(k)}</td><td style="padding:6px 0;white-space:pre-wrap">${escapeHtml(v)}</td></tr>`
          )
          .join("\n        ")}
      </table>
      ${
        button
          ? `<p style="margin:24px 0 0"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#1e40af;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:6px;font-size:14px">${escapeHtml(button.label)}</a></p>`
          : ""
      }
    </td></tr>
    <tr><td style="padding:12px 24px;color:#94a3b8;font-size:12px;border-top:1px solid #e2e8f0">This is an automatic message from EAG Softwares HRMS.</td></tr>
  </table>
</body></html>`;
}

function leaveRows(l: Pick<LeaveEmailInput, "employeeName" | "employeeCode" | "leaveType" | "startDate" | "endDate" | "days" | "reason">) {
  const range = l.startDate === l.endDate ? formatDay(l.startDate) : `${formatDay(l.startDate)} to ${formatDay(l.endDate)}`;
  return [
    ["Employee", `${l.employeeName} (${l.employeeCode})`],
    ["Leave type", l.leaveType],
    ["Dates", range],
    ["Working days", String(l.days)],
    ["Reason", l.reason],
  ] as [string, string][];
}

const dayWord = (days: number) => `${days} working day${days === 1 ? "" : "s"}`;
const footer = "This is an automatic message from EAG Softwares HRMS.";

// To the reviewer: a request is waiting (for the manager, or for HR / Super Admin)
export function leaveRequestEmail(l: LeaveEmailInput) {
  const rows = leaveRows(l);
  const finalStep = l.stage === "HR" && Boolean(l.managerName);

  if (finalStep) rows.push(["Approved by manager", l.managerName as string]);
  if (finalStep && l.managerRemarks) rows.push(["Manager's remarks", l.managerRemarks]);

  // Names and reasons are typed by users: strip line breaks from the subject
  const subject = oneLine(
    finalStep
      ? `Leave awaiting final approval: ${l.employeeName} (${l.leaveType}, ${dayWord(l.days)})`
      : `Leave request: ${l.employeeName} (${l.leaveType}, ${dayWord(l.days)})`
  );

  const intro = finalStep
    ? `${l.employeeName}'s leave has been approved by their manager and is waiting for your final approval.`
    : `${l.employeeName} has applied for leave and it is waiting for your review.`;

  const text = [
    intro,
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    `Review it in the HRMS: ${l.reviewUrl}`,
    "",
    footer,
  ].join("\n");

  const introHtml = finalStep
    ? `<strong>${escapeHtml(l.employeeName)}</strong>'s leave has been approved by their manager and is waiting for your final approval.`
    : `<strong>${escapeHtml(l.employeeName)}</strong> has applied for leave and it is waiting for your review.`;

  return { subject, text, html: shell(introHtml, rows, { label: "Review the request", url: l.reviewUrl }) };
}

export type LeaveDecisionEmailInput = {
  employeeName: string;
  employeeCode: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  decision: "Approved" | "Rejected";
  decidedBy: string; // name of whoever decided
  decidedByRole: "manager" | "HR / Admin";
  remarks?: string; // required when rejected
  leaveUrl: string;
};

// To the employee: the final result of their request
export function leaveDecisionEmail(l: LeaveDecisionEmailInput) {
  const rejected = l.decision === "Rejected";
  const subject = oneLine(`Your leave was ${l.decision.toLowerCase()}: ${l.leaveType}, ${dayWord(l.days)}`);

  const rows = leaveRows(l);
  rows.push([rejected ? "Rejected by" : "Approved by", `${l.decidedBy} (${l.decidedByRole})`]);
  if (l.remarks) rows.push([rejected ? "Reason for rejection" : "Remarks", l.remarks]);

  const intro = rejected
    ? `Your leave request was rejected by your ${l.decidedByRole === "manager" ? "manager" : "HR / Admin"}. It has not been forwarded any further.`
    : "Your leave request has been approved.";

  const text = [intro, "", ...rows.map(([k, v]) => `${k}: ${v}`), "", `See it in the HRMS: ${l.leaveUrl}`, "", footer].join("\n");

  return { subject, text, html: shell(escapeHtml(intro), rows, { label: "Open my leave", url: l.leaveUrl }) };
}

export type ManagerChangeEmailInput = {
  newManagerName: string;
  employeeName: string;
  employeeCode: string;
  leaves: number;
  corrections: number;
  reviewUrl: string;
};

// To the new reporting manager: open requests have moved to their account
export function managerChangeEmail(m: ManagerChangeEmailInput) {
  const parts: string[] = [];
  if (m.leaves) parts.push(`${m.leaves} leave request${m.leaves === 1 ? "" : "s"}`);
  if (m.corrections) parts.push(`${m.corrections} attendance correction request${m.corrections === 1 ? "" : "s"}`);
  const waiting = parts.join(" and ");

  const subject = oneLine(`${m.employeeName} now reports to you: ${waiting} waiting`);
  const intro = `${m.employeeName} (${m.employeeCode}) now reports to you. ${waiting} from them ${m.leaves + m.corrections === 1 ? "is" : "are"} now waiting for your approval.`;

  const rows: [string, string][] = [["Employee", `${m.employeeName} (${m.employeeCode})`]];
  if (m.leaves) rows.push(["Leave requests", String(m.leaves)]);
  if (m.corrections) rows.push(["Attendance corrections", String(m.corrections)]);

  const text = [intro, "", ...rows.map(([k, v]) => `${k}: ${v}`), "", `Review them in the HRMS: ${m.reviewUrl}`, "", footer].join("\n");

  return { subject, text, html: shell(escapeHtml(intro), rows, { label: "Review the requests", url: m.reviewUrl }) };
}