
// Leave policy rules (EAG Leave Policy 2026), shared by the API and the UI.
// No database code here. Each leave type carries its own rule settings, so HR
// can adjust them on the Leave Types page without code changes.
import { datesBetween, leaveDays } from "@/lib/leave";

export const GENDERS = ["Male", "Female"] as const;

export type LeaveRules = {
  annualQuota: number;
  isPaid: boolean; // unpaid days are loss of pay in payroll
  proRata: boolean; // joiners get a share of the year's quota
  carryForwardMax: number; // unused days that roll into next year (0 = none)
  countCalendarDays: boolean; // weekends and holidays count (e.g. maternity)
  eligibleGender: "" | "Male" | "Female";
  excludedGender: "" | "Male" | "Female";
  minServiceDays: number; // days employed before this leave can start
  maxOccasions: number; // times in a whole career (0 = no limit)
  occasionGroup: string; // types sharing that limit, e.g. Maternity + adoption
  minNoticeDays: number; // advance notice asked for (a warning, not a block)
  certificateAfterDays: number; // longer leave needs a certificate (a warning)
  lastResort: boolean; // only when general paid leave is used up (Loss of Pay)
};

export const DEFAULT_RULES: Omit<LeaveRules, "annualQuota"> = {
  isPaid: true,
  proRata: false,
  carryForwardMax: 0,
  countCalendarDays: false,
  eligibleGender: "",
  excludedGender: "",
  minServiceDays: 0,
  maxOccasions: 0,
  occasionGroup: "",
  minNoticeDays: 0,
  certificateAfterDays: 0,
  lastResort: false,
};

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

// Days a request uses: working days, or every calendar day for types like maternity
export function countLeaveDays(
  start: string,
  end: string,
  holidays: ReadonlySet<string>,
  calendarDays: boolean
) {
  return calendarDays
    ? datesBetween(start, end).length
    : leaveDays(start, end, holidays).length;
}

// The year's quota. Pro-rata types give joiners a share for the months left,
// counting the joining month (joined in July → 6/12 of the quota).
export function entitlementFor(
  rules: Pick<LeaveRules, "annualQuota" | "proRata">,
  year: number,
  joined: string | null
) {
  if (!rules.proRata || !joined) return rules.annualQuota;
  const joinYear = Number(joined.slice(0, 4));
  if (joinYear > year) return 0;
  if (joinYear < year) return rules.annualQuota;
  const monthsLeft = 12 - (Number(joined.slice(5, 7)) - 1);
  return Math.round((rules.annualQuota * monthsLeft) / 12);
}

// Unused days brought into `year` from earlier years, capped at carryForwardMax
// at every year end. `approvedByYear` holds approved days per year (by start date).
export function carriedInto(
  rules: Pick<LeaveRules, "annualQuota" | "proRata" | "carryForwardMax">,
  year: number,
  joined: string | null,
  approvedByYear: ReadonlyMap<number, number>
) {
  if (rules.carryForwardMax <= 0) return 0;
  const first = Math.max(
    joined ? Number(joined.slice(0, 4)) : year,
    year - 10
  );
  let carry = 0;
  for (let y = first; y < year; y++) {
    const left =
      entitlementFor(rules, y, joined) +
      carry -
      (approvedByYear.get(y) ?? 0);
    carry = Math.min(rules.carryForwardMax, Math.max(0, left));
  }
  return carry;
}

// Why this employee cannot take this leave starting on `start`, or null
export function eligibilityError(
  name: string,
  rules: Pick<
    LeaveRules,
    "eligibleGender" | "minServiceDays" | "maxOccasions"
  > &
    Partial<Pick<LeaveRules, "excludedGender">>,
  employee: { gender?: string | null; joined: string | null },
  start: string,
  occasionsUsed: number
): string | null {
  if (rules.eligibleGender) {
    if (!employee.gender) {
      return `${name} needs your gender on your employee record. Please ask HR to update it.`;
    }
    if (employee.gender !== rules.eligibleGender) {
      return `${name} is only available to ${rules.eligibleGender.toLowerCase()} employees`;
    }
  }

  // An excluded gender is blocked only when the employee's gender matches.
  // Female and Other employees are therefore allowed when Male is excluded.
  if (
    rules.excludedGender &&
    employee.gender === rules.excludedGender
  ) {
    return `${name} is not available to ${rules.excludedGender.toLowerCase()} employees`;
  }

  if (rules.minServiceDays > 0) {
    if (!employee.joined) {
      return `${name} needs your joining date on your employee record. Please ask HR to update it.`;
    }
    const served = dayNumber(start) - dayNumber(employee.joined);
    if (served < rules.minServiceDays) {
      return `${name} is available after ${rules.minServiceDays} days of service (${served < 0 ? 0 : served} days by the start date)`;
    }
  }

  if (
    rules.maxOccasions > 0 &&
    occasionsUsed >= rules.maxOccasions
  ) {
    return `${name} can be taken at most ${rules.maxOccasions} time${rules.maxOccasions === 1 ? "" : "s"} in your career`;
  }

  return null;
}

// Gentle reminders from the policy shown while applying (they do not block)
export function policyWarnings(
  rules: Pick<LeaveRules, "minNoticeDays" | "certificateAfterDays">,
  start: string,
  today: string,
  days: number
): string[] {
  const warnings: string[] = [];

  if (
    rules.minNoticeDays > 0 &&
    start &&
    dayNumber(start) - dayNumber(today) < rules.minNoticeDays
  ) {
    warnings.push(
      `The leave policy asks for at least ${rules.minNoticeDays} days' notice for this leave. You can still apply; your manager will decide.`
    );
  }

  if (
    rules.certificateAfterDays > 0 &&
    days > rules.certificateAfterDays
  ) {
    warnings.push(
      `For more than ${rules.certificateAfterDays} days, a certificate from a licensed physician is required. Upload it under My Profile → Documents.`
    );
  }

  return warnings;
}

// Leave nobody can plan (illness, a death, childbirth) is not refused because
// a teammate is already off. Matched by name, so "Maternity Leave (Adoption)" counts.
const UNPLANNED_LEAVE = /^(sick|bereavement|maternity)\b/i;

export function skipsTeamRule(typeName: string) {
  return UNPLANNED_LEAVE.test(typeName.trim());
}

// Working days (not weekends or company holidays) that a new leave shares with
// other people's leave. Used for the one-person-per-team-per-day rule.
export function clashingDays(
  start: string,
  end: string,
  others: { startDate: string; endDate: string }[],
  holidays: ReadonlySet<string>
): string[] {
  const mine = new Set(leaveDays(start, end, holidays));
  const shared = new Set<string>();

  for (const o of others) {
    for (const d of datesBetween(o.startDate, o.endDate)) {
      if (mine.has(d)) shared.add(d);
    }
  }

  return [...shared].sort();
}

// Short plain-English description of a type's rules, for the UI
export function describeRules(r: Partial<LeaveRules>): string[] {
  const out: string[] = [];

  if (r.isPaid === false) out.push("Unpaid (loss of pay)");
  if (r.lastResort) out.push("Only when Earned Leave is used up");
  if (r.countCalendarDays) out.push("Counts all calendar days");
  if (r.eligibleGender) out.push(`${r.eligibleGender} employees only`);
  if (r.excludedGender) out.push(`${r.excludedGender} employees excluded`);
  if (r.minServiceDays) out.push(`After ${r.minServiceDays} days of service`);
  if (r.maxOccasions) out.push(`Max ${r.maxOccasions} times per career`);
  if (r.proRata) out.push("Pro-rata for new joiners");
  if (r.carryForwardMax) out.push(`Up to ${r.carryForwardMax} days carry forward`);
  if (r.minNoticeDays) out.push(`${r.minNoticeDays} days' notice`);
  if (r.certificateAfterDays) {
    out.push(`Certificate if over ${r.certificateAfterDays} days`);
  }

  return out;
}

// Validates the rule fields of a leave type (only the ones sent)
export function validateRules(
  b: Record<string, unknown>
): { data?: Partial<LeaveRules>; error?: string } {
  const data: Partial<LeaveRules> = {};

  const bools = [
    "isPaid",
    "proRata",
    "countCalendarDays",
    "lastResort",
  ] as const;

  for (const key of bools) {
    if (b[key] === undefined) continue;
    if (typeof b[key] !== "boolean") {
      return { error: `Invalid value for ${key}` };
    }
    data[key] = b[key] as boolean;
  }

  const ints: [keyof LeaveRules, number, string][] = [
    ["carryForwardMax", 365, "Carry forward"],
    ["minServiceDays", 3650, "Minimum service"],
    ["maxOccasions", 20, "Times per career"],
    ["minNoticeDays", 365, "Notice days"],
    ["certificateAfterDays", 365, "Certificate after"],
  ];

  for (const [key, max, label] of ints) {
    if (b[key] === undefined) continue;
    const n = b[key] === "" ? 0 : Number(b[key]);

    if (!Number.isInteger(n) || n < 0 || n > max) {
      return {
        error: `${label} must be a whole number from 0 to ${max}`,
      };
    }

    (data as Record<string, number>)[key] = n;
  }

  if (b.eligibleGender !== undefined) {
    if (
      b.eligibleGender !== "" &&
      !(GENDERS as readonly unknown[]).includes(b.eligibleGender)
    ) {
      return { error: "Invalid gender" };
    }
    data.eligibleGender = b.eligibleGender as LeaveRules["eligibleGender"];
  }

  if (b.excludedGender !== undefined) {
    if (
      b.excludedGender !== "" &&
      !(GENDERS as readonly unknown[]).includes(b.excludedGender)
    ) {
      return { error: "Invalid excluded gender" };
    }
    data.excludedGender =
      b.excludedGender as LeaveRules["excludedGender"];
  }

  if (b.occasionGroup !== undefined) {
    if (
      typeof b.occasionGroup !== "string" ||
      b.occasionGroup.length > 50
    ) {
      return {
        error: "Shared limit group must be 50 characters or fewer",
      };
    }
    data.occasionGroup = b.occasionGroup.trim();
  }

  return { data };
}
