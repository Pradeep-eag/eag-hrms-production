import Link from "next/link";
import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db";
import { getSessionUser, type SessionUser } from "@/lib/session";
import { employeeFieldScope } from "@/lib/employee-scope";
import { formatTime, istDate } from "@/lib/attendance";
import { leaveBalances, type LeaveBalance } from "@/lib/leave-balance";
import { Card, PageContainer, PageHeader, StatCard, StatusBadge, formatDate } from "@/components/ui";
import Employee from "@/models/Employee";
import Department from "@/models/Department";
import Attendance from "@/models/Attendance";
import AttendanceCorrection from "@/models/AttendanceCorrection";
import Leave from "@/models/Leave";
import Holiday from "@/models/Holiday";
import "@/models/Designation";
import "@/models/LeaveType";

const UPCOMING_MODULES = [
  { name: "Announcements", description: "Company announcements and notifications." },
  { name: "Offboarding", description: "Resignations, exit checklists and final settlement." },
];

type EmployeeRef = { _id: unknown; employeeId: string; firstName: string; lastName: string } | null;

const linkClass = "text-sm font-medium text-blue-800 hover:underline";

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/?session=expired");

  await connectDB();
  const today = istDate();
  const canSeeOrg = user.permissions.includes("employee.read.all");
  const canReview =
    user.permissions.includes("leave.review") || user.permissions.includes("attendance.correction.review");

  return (
    <PageContainer>
      <PageHeader
        title={`Welcome, ${user.name.split(" ")[0]}`}
        description={`${new Date(`${today}T00:00:00Z`).toLocaleDateString("en-IN", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        })} · EAG Softwares Human Resource Management System`}
      />

      <div className="space-y-8">
        {user.employeeId ? (
          <MyDay employeeId={user.employeeId} today={today} />
        ) : (
          !canSeeOrg && (
            <Card>
              <p className="p-6 text-sm text-slate-500">
                Your login is not linked to an employee record yet. Please contact HR.
              </p>
            </Card>
          )
        )}

        {canReview && <PendingApprovals user={user} />}

        {canSeeOrg && <OrgToday today={today} />}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {user.employeeId && <LeaveBalanceCard employeeId={user.employeeId} year={today.slice(0, 4)} />}
          <UpcomingHolidays today={today} />
        </div>

        {canSeeOrg && <OrgOverview />}

        <Card title="Upcoming Modules">
          <ul className="divide-y divide-slate-200">
            {UPCOMING_MODULES.map((module) => (
              <li key={module.name} className="px-5 py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-800">{module.name}</p>
                  <p className="text-sm text-slate-500">{module.description}</p>
                </div>
                <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Planned</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </PageContainer>
  );
}

function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-4">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">{children}</h2>
      {action}
    </div>
  );
}

// The signed-in person's own day: attendance, leave left, open requests, next holiday
async function MyDay({ employeeId, today }: { employeeId: string; today: string }) {
  const [attendance, balances, pendingLeaves, pendingCorrections, nextHoliday] = await Promise.all([
    Attendance.findOne({ employee: employeeId, date: today }).lean(),
    leaveBalances(employeeId, today.slice(0, 4)),
    Leave.countDocuments({ employee: employeeId, status: "Pending" }),
    AttendanceCorrection.countDocuments({ employee: employeeId, status: "Pending" }),
    Holiday.findOne({ date: { $gte: today } }).sort({ date: 1 }).lean(),
  ]);

  let attendanceValue = "Not checked in";
  let attendanceTone: "default" | "green" | "amber" | "red" = "amber";
  if (attendance?.status === "Leave") {
    attendanceValue = "On leave";
    attendanceTone = "default";
  } else if (attendance?.status === "Absent") {
    attendanceValue = "Absent";
    attendanceTone = "red";
  } else if (attendance?.checkOut) {
    attendanceValue = `${formatTime(attendance.checkIn)} – ${formatTime(attendance.checkOut)}`;
    attendanceTone = "green";
  } else if (attendance?.checkIn) {
    attendanceValue = `In at ${formatTime(attendance.checkIn)}`;
    attendanceTone = "green";
  }

  // Everyday paid leave only (Earned, Sick): life-event leave such as maternity
  // and unpaid Loss of Pay would make this number misleading
  const remaining = balances
    .filter(isEverydayLeave)
    .reduce((sum, b) => sum + Math.max(0, b.remaining), 0);
  const openRequests = pendingLeaves + pendingCorrections;

  return (
    <section>
      <SectionTitle action={<Link href="/dashboard/attendance" className={linkClass}>Check in / out →</Link>}>
        My Day
      </SectionTitle>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Today's Attendance" value={<span className="text-lg">{attendanceValue}</span>} tone={attendanceTone} />
        <StatCard label="Leave Days Left" value={remaining} tone="green" />
        <StatCard label="My Open Requests" value={openRequests} tone={openRequests ? "amber" : "default"} />
        <StatCard
          label="Next Holiday"
          value={
            nextHoliday ? (
              <span className="text-lg">
                {nextHoliday.name}
                <span className="block text-xs font-normal text-slate-500">{formatDate(nextHoliday.date)}</span>
              </span>
            ) : (
              <span className="text-lg">None scheduled</span>
            )
          }
        />
      </div>
    </section>
  );
}

// Requests waiting for this reviewer (never their own), scoped like the review pages
async function PendingApprovals({ user }: { user: SessionUser }) {
  const scope = await employeeFieldScope(user);
  if (!scope) return null;
  const notMine = user.employeeId ? [{ employee: { $ne: user.employeeId } }] : [];
  const filter = (extra: Record<string, unknown>) => ({ $and: [scope, ...notMine, extra] });

  const [leaves, corrections] = await Promise.all([
    user.permissions.includes("leave.review") ? Leave.countDocuments(filter({ status: "Pending" })) : null,
    user.permissions.includes("attendance.correction.review")
      ? AttendanceCorrection.countDocuments(filter({ status: "Pending" }))
      : null,
  ]);

  return (
    <section>
      <SectionTitle>Waiting for Your Approval</SectionTitle>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {leaves !== null && (
          <ApprovalTile label="Leave requests" count={leaves} href="/dashboard/leave" />
        )}
        {corrections !== null && (
          <ApprovalTile label="Attendance correction requests" count={corrections} href="/dashboard/attendance" />
        )}
      </div>
    </section>
  );
}

function ApprovalTile({ label, count, href }: { label: string; count: number; href: string }) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-5 py-4 shadow-xs hover:border-blue-800/40 hover:bg-slate-50 transition"
    >
      <div>
        <p className="text-sm font-medium text-slate-800">{label}</p>
        <p className="text-xs text-slate-500">{count ? "Review now →" : "Nothing pending"}</p>
      </div>
      <span
        className={`min-w-10 rounded-md px-2.5 py-1 text-center text-lg font-semibold tabular-nums ${
          count ? "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200" : "bg-slate-100 text-slate-500"
        }`}
      >
        {count}
      </span>
    </Link>
  );
}

// Company-wide picture for today (HR and Super Admin)
async function OrgToday({ today }: { today: string }) {
  const [activeCount, attendanceCounts, onLeave] = await Promise.all([
    Employee.countDocuments({ employmentStatus: { $ne: "Exited" } }),
    Attendance.aggregate<{ _id: string; count: number }>([
      { $match: { date: today } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Leave.find({ status: "Approved", startDate: { $lte: today }, endDate: { $gte: today } })
      .populate("employee", "employeeId firstName lastName")
      .populate("leaveType", "name")
      .sort({ endDate: 1 })
      .limit(20)
      .lean(),
  ]);

  const count = (status: string) => attendanceCounts.find((c) => c._id === status)?.count ?? 0;
  const present = count("Present");
  // Approved leave counts even if the attendance day was not written yet
  const leaveToday = Math.max(count("Leave"), onLeave.length);
  const notIn = Math.max(0, activeCount - present - leaveToday - count("Absent"));

  return (
    <section>
      <SectionTitle action={<Link href="/dashboard/attendance" className={linkClass}>Attendance →</Link>}>
        Today Across the Company
      </SectionTitle>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Present" value={present} tone="green" />
        <StatCard label="On Leave" value={leaveToday} />
        <StatCard label="Not Checked In" value={notIn} tone="amber" />
        <StatCard label="Marked Absent" value={count("Absent")} tone="red" />
      </div>

      <Card title="On Leave Today" className="mt-4">
        {onLeave.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">Nobody is on approved leave today.</p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {onLeave.map((leave) => {
              const employee = leave.employee as unknown as EmployeeRef;
              const type = leave.leaveType as unknown as { name?: string } | null;
              return (
                <li key={String(leave._id)} className="px-5 py-3 flex items-center justify-between gap-4 text-sm">
                  <div className="min-w-0">
                    {employee ? (
                      <Link href={`/dashboard/employees/${employee._id}`} className="font-medium text-slate-900 hover:text-blue-800 hover:underline">
                        {employee.firstName} {employee.lastName}
                      </Link>
                    ) : (
                      <span className="font-medium text-slate-900">Unknown employee</span>
                    )}
                    <p className="text-slate-500 truncate">
                      {employee?.employeeId} · {type?.name ?? "Leave"}
                    </p>
                  </div>
                  <span className="text-slate-500 whitespace-nowrap">
                    {leave.startDate === leave.endDate ? "Today only" : `Until ${formatDate(leave.endDate)}`}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </section>
  );
}

// Leave people use through the year, as opposed to one-off life events
// (maternity, paternity: career limits) and unpaid Loss of Pay
function isEverydayLeave(b: LeaveBalance) {
  return b.isPaid && !b.lastResort && !b.maxOccasions;
}

async function LeaveBalanceCard({ employeeId, year }: { employeeId: string; year: string }) {
  const balances = (await leaveBalances(employeeId, year)).filter(isEverydayLeave);
  return (
    <Card title={`My Leave Balance (${year})`} actions={<Link href="/dashboard/leave" className={linkClass}>Apply →</Link>}>
      {balances.length === 0 ? (
        <p className="p-5 text-sm text-slate-500">No leave types are set up yet.</p>
      ) : (
        <ul className="divide-y divide-slate-200">
          {balances.map((b) => {
            const used = b.approved + b.pending;
            const percent = b.annualQuota ? Math.min(100, Math.round((used / b.annualQuota) * 100)) : 0;
            return (
              <li key={b.leaveType} className="px-5 py-3">
                <div className="flex items-baseline justify-between gap-4 text-sm">
                  <span className="font-medium text-slate-800">{b.name}</span>
                  <span className="tabular-nums text-slate-600">
                    <span className="font-semibold text-slate-900">{Math.max(0, b.remaining)}</span> of {b.annualQuota} left
                    {b.pending > 0 && <span className="text-amber-700"> · {b.pending} pending</span>}
                  </span>
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden" aria-hidden>
                  <div className="h-full bg-blue-800" style={{ width: `${percent}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

async function UpcomingHolidays({ today }: { today: string }) {
  const holidays = await Holiday.find({ date: { $gte: today } }).sort({ date: 1 }).limit(5).lean();
  return (
    <Card title="Upcoming Holidays" actions={<Link href="/dashboard/holidays" className={linkClass}>Calendar →</Link>}>
      {holidays.length === 0 ? (
        <p className="p-5 text-sm text-slate-500">No upcoming holidays.</p>
      ) : (
        <ul className="divide-y divide-slate-200">
          {holidays.map((h) => (
            <li key={String(h._id)} className="px-5 py-3 flex items-center justify-between gap-4 text-sm">
              <span className="font-medium text-slate-800">{h.name}</span>
              <span className="text-slate-500 whitespace-nowrap">
                {new Date(`${h.date}T00:00:00Z`).toLocaleDateString("en-IN", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  timeZone: "UTC",
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// Headcount and recent joiners (HR and Super Admin)
async function OrgOverview() {
  const [statusCounts, departmentCount, recent] = await Promise.all([
    Employee.aggregate<{ _id: string; count: number }>([
      { $group: { _id: "$employmentStatus", count: { $sum: 1 } } },
    ]),
    Department.countDocuments({ isActive: true }),
    Employee.find()
      .select("employeeId firstName lastName employmentStatus dateOfJoining designation")
      .populate("designation", "name")
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  const byStatus = Object.fromEntries(statusCounts.map((s) => [s._id, s.count]));
  const total = statusCounts.reduce((sum, s) => sum + s.count, 0);

  return (
    <section>
      <SectionTitle>Workforce</SectionTitle>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Employees" value={total} />
        <StatCard label="Active" value={byStatus["Active"] ?? 0} tone="green" />
        <StatCard label="On Notice Period" value={byStatus["On Notice Period"] ?? 0} tone="amber" />
        <StatCard label="Departments" value={departmentCount} />
      </div>

      <Card
        title="Recent Employee Additions"
        className="mt-4"
        actions={<Link href="/dashboard/employees" className={linkClass}>View all →</Link>}
      >
        {recent.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No employees yet.</p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {recent.map((employee) => (
              <li key={String(employee._id)} className="px-5 py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <Link
                    href={`/dashboard/employees/${employee._id}`}
                    className="font-medium text-slate-900 hover:text-blue-800 hover:underline"
                  >
                    {employee.firstName} {employee.lastName}
                  </Link>
                  <p className="text-sm text-slate-500 truncate">
                    {employee.employeeId} ·{" "}
                    {(employee.designation as unknown as { name?: string } | null)?.name ?? "No designation"} ·
                    Joined {formatDate(employee.dateOfJoining)}
                  </p>
                </div>
                <StatusBadge status={employee.employmentStatus} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}
