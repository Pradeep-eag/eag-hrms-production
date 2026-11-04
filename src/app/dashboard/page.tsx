import Link from "next/link";
import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { Card, PageContainer, PageHeader, StatCard, StatusBadge, formatDate } from "@/components/ui";
import Employee from "@/models/Employee";
import Department from "@/models/Department";
import "@/models/Designation";

const UPCOMING_MODULES = [
  { name: "Documents", description: "Upload and manage employee documents securely." },
  { name: "Attendance", description: "Check-in / check-out and attendance history." },
  { name: "Leave Management", description: "Leave applications, approvals and balances." },
  { name: "Payroll", description: "Salary structure, payroll records and payslips." },
  { name: "Performance", description: "Reviews, goals, KPIs and feedback." },
  { name: "Announcements", description: "Company announcements and notifications." },
];

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/?session=expired");

  const canSeeOrg = user.permissions.includes("employee.read.all");

  return (
    <PageContainer>
      <PageHeader
        title={`Welcome, ${user.name.split(" ")[0]}`}
        description="EAG Softwares Human Resource Management System"
      />

      {canSeeOrg ? <HrOverview /> : <PersonalOverview employeeId={user.employeeId} />}

      <div className="mt-8">
        <h2 className="text-lg font-semibold text-slate-900 mb-3">Coming in later phases</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {UPCOMING_MODULES.map((module) => (
            <div
              key={module.name}
              className="rounded-xl border border-dashed border-slate-300 bg-white/60 p-5"
            >
              <h3 className="font-semibold text-slate-700">{module.name}</h3>
              <p className="mt-1 text-sm text-slate-500">{module.description}</p>
            </div>
          ))}
        </div>
      </div>
    </PageContainer>
  );
}

// Organisation-wide numbers for HR and Super Admin
async function HrOverview() {
  await connectDB();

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
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Employees" value={total} />
        <StatCard label="Active" value={byStatus["Active"] ?? 0} tone="green" />
        <StatCard label="On Notice Period" value={byStatus["On Notice Period"] ?? 0} tone="amber" />
        <StatCard label="Departments" value={departmentCount} />
      </div>

      <Card
        title="Recent Employee Additions"
        className="mt-6"
        actions={
          <Link href="/dashboard/employees" className="text-sm font-medium text-blue-600 hover:underline">
            View all →
          </Link>
        }
      >
        {recent.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No employees yet.</p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {recent.map((employee) => (
              <li key={String(employee._id)} className="px-6 py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <Link
                    href={`/dashboard/employees/${employee._id}`}
                    className="font-medium text-slate-900 hover:text-blue-600 hover:underline"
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
    </>
  );
}

// Managers and employees see their own summary for now. Attendance, leave
// balance and announcements are added here in later phases (spec section 17).
async function PersonalOverview({ employeeId }: { employeeId: string | null }) {
  if (!employeeId) {
    return (
      <Card>
        <p className="p-6 text-sm text-slate-500">
          Your login is not linked to an employee record yet. Please contact HR.
        </p>
      </Card>
    );
  }

  return (
    <Card>
      <div className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-semibold text-slate-900">Your profile</h2>
          <p className="text-sm text-slate-500">
            View your personal and employment details.
          </p>
        </div>
        <Link
          href={`/dashboard/employees/${employeeId}`}
          className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Open my profile
        </Link>
      </div>
    </Card>
  );
}
