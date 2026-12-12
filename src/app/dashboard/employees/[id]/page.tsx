"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useCan, useCurrentUser } from "@/components/CurrentUserProvider";
import DocumentsPanel from "@/components/DocumentsPanel";
import EmployeeDetailsUpdate from "@/components/EmployeeDetailsUpdate";
import EmployeeLoginCard from "@/components/EmployeeLoginCard";
import SalaryPanel from "@/components/payroll/SalaryPanel";
import BankPanel from "@/components/BankPanel";
import {
  Alert,
  Card,
  DetailItem,
  PageContainer,
  StatusBadge,
  dangerButtonClass,
  formatDate,
  primaryButtonClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client-api";
import { useApiData } from "@/lib/use-api-data";
import type { EmployeeDetail } from "@/types/employee";

const TABS = ["Overview", "Personal", "Employment", "Emergency Contact", "Bank Details", "Documents", "Salary"] as const;
type Tab = (typeof TABS)[number];

export default function EmployeeProfilePage() {
  const { id } = useParams<{ id: string }>();
  const can = useCan();
  const currentUser = useCurrentUser();

  const {
    data,
    error: loadError,
    loading,
    reload,
  } = useApiData<{ employee: EmployeeDetail }>(`/api/employees/${id}`);
  const employee = data?.employee ?? null;

  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<Tab>("Overview");
  const [exiting, setExiting] = useState(false);

  const error = actionError || loadError || "";

  async function handleMarkExited() {
    if (!employee) return;
    const confirmed = window.confirm(
      `Mark ${employee.firstName} ${employee.lastName} as Exited?\n\nThe record will be kept for history.`
    );
    if (!confirmed) return;

    try {
      setExiting(true);
      setNotice("");
      setActionError("");
      await apiFetch(`/api/employees/${id}`, { method: "DELETE" });
      setNotice("Employee marked as exited.");
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to update employee.");
    } finally {
      setExiting(false);
    }
  }

  const isOwnProfile = currentUser.employeeId === id;
  const backHref = can("employee.read.all") || can("employee.read.team") ? "/dashboard/employees" : "/dashboard";

  if (loading && !employee) {
    return (
      <PageContainer>
        <p className="text-center text-slate-500">Loading employee profile...</p>
      </PageContainer>
    );
  }

  if (!employee) {
    return (
      <PageContainer>
        <Card>
          <div className="p-8 text-center">
            <h1 className="text-xl font-semibold text-red-700">Employee not found</h1>
            <p className="mt-2 text-slate-500">
              {error || "The employee does not exist or you do not have access to it."}
            </p>
            <Link href={backHref} className={`${primaryButtonClass} mt-6`}>
              Go back
            </Link>
          </div>
        </Card>
      </PageContainer>
    );
  }

  const fullName = `${employee.firstName} ${employee.lastName}`;
  const manager = employee.reportingManager
    ? `${employee.reportingManager.firstName} ${employee.reportingManager.lastName} (${employee.reportingManager.employeeId})`
    : null;

  // The API leaves private fields out when the viewer may not see them
  const hasPrivateAccess = can("employee.read.all") || isOwnProfile;
  // Salary: payroll staff, or the employee themselves (never their manager)
  const canSeeSalary = can("payroll.manage") || (isOwnProfile && can("payroll.read.self"));
  // Bank details: HR, or the employee themselves (never their manager)
  const canSeeBank = can("bank.manage") || (isOwnProfile && can("bank.self"));
  const tabs = TABS.filter(
    (name) => (name !== "Salary" || canSeeSalary) && (name !== "Bank Details" || canSeeBank)
  );

  return (
    <PageContainer>
      <Link
        href={backHref}
        className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-blue-800 hover:underline"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M19 12H5" />
          <path d="m12 19-7-7 7-7" />
        </svg>
        <span>Back</span>
      </Link>

      {notice && <div className="mb-4"><Alert tone="success">{notice}</Alert></div>}
      {error && <div className="mb-4"><Alert tone="error">{error}</Alert></div>}

      {/* Profile header */}
      <Card>
        <div className="p-6 flex flex-col md:flex-row md:items-center gap-5">
          <div className="w-20 h-20 shrink-0 rounded-full bg-slate-100 text-slate-700 ring-1 ring-slate-200 flex items-center justify-center text-2xl font-bold">
            {employee.firstName.charAt(0)}
            {employee.lastName.charAt(0)}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{fullName}</h1>
              <StatusBadge status={employee.employmentStatus} />
            </div>
            <p className="mt-1 text-slate-600">
              {employee.designation?.name || "Designation not assigned"}
              {employee.department?.name ? ` · ${employee.department.name}` : ""}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {employee.employeeId} · Joined {formatDate(employee.dateOfJoining)}
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            {can("employee.update") && (
              <Link href={`/dashboard/employees/${id}/edit`} className={primaryButtonClass}>
                Edit
              </Link>
            )}
            {can("employee.exit") && employee.employmentStatus !== "Exited" && (
              <button type="button" onClick={handleMarkExited} disabled={exiting} className={dangerButtonClass}>
                {exiting ? "Updating..." : "Mark as Exited"}
              </button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="border-t border-slate-200 px-2 sm:px-4 overflow-x-auto">
          <div role="tablist" className="flex gap-1">
            {tabs.map((name) => (
              <button
                key={name}
                type="button"
                role="tab"
                aria-selected={tab === name}
                onClick={() => setTab(name)}
                className={`whitespace-nowrap px-4 py-3 text-sm font-medium border-b-2 transition ${
                  tab === name
                    ? "border-blue-800 text-blue-800"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* HR: create this employee's login and see the temporary password here */}
      {can("user.manage") && !isOwnProfile && (
        <EmployeeLoginCard employeeId={id} exited={employee.employmentStatus === "Exited"} />
      )}

      {/* Tab content */}
      <Card className="mt-6">
        <div role="tabpanel" className="p-6">
          {tab === "Overview" && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <DetailItem label="Employee ID" value={employee.employeeId} />
              <DetailItem label="Official Email" value={employee.email} />
              <DetailItem label="Phone" value={employee.phoneNumber} />
              <DetailItem label="Department" value={employee.department?.name} />
              <DetailItem label="Designation" value={employee.designation?.name} />
              <DetailItem label="Team Manager" value={manager} />
              <DetailItem label="Joining Date" value={formatDate(employee.dateOfJoining)} />
              <DetailItem label="Employment Status" value={employee.employmentStatus} />
            </div>
          )}

                    {tab === "Personal" &&
            (hasPrivateAccess ? (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  <DetailItem label="Full Name" value={fullName} />
                  <DetailItem label="Phone" value={employee.phoneNumber} />
                  <DetailItem label="Official Email" value={employee.email} />
                  <DetailItem label="Personal Email" value={employee.personalEmail} />
                  <DetailItem label="Gender" value={employee.gender} />
                  <DetailItem label="Date of Birth" value={formatDate(employee.dateOfBirth)} />
                  <DetailItem label="Address" value={employee.address} className="md:col-span-2 lg:col-span-3" />
                </div>

                {isOwnProfile && <EmployeeDetailsUpdate />}
              </div>
            ) : (
              <RestrictedNotice />
            ))}

          {tab === "Employment" && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <DetailItem label="Department" value={employee.department?.name} />
              <DetailItem label="Designation" value={employee.designation?.name} />
              <DetailItem label="Team Manager" value={manager} />
              <DetailItem label="Employment Type" value={employee.employmentType} />
              <DetailItem label="Employment Status" value={employee.employmentStatus} />
              <DetailItem label="Joining Date" value={formatDate(employee.dateOfJoining)} />
              <DetailItem label="Work Location" value={employee.workLocation} />
            </div>
          )}

          {tab === "Emergency Contact" &&
            (hasPrivateAccess ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <DetailItem label="Name" value={employee.emergencyContact?.contactName} />
                <DetailItem label="Relationship" value={employee.emergencyContact?.relationship} />
                <DetailItem label="Phone" value={employee.emergencyContact?.phoneNumber} />
                <DetailItem label="Alternate Phone" value={employee.emergencyContact?.alternatePhoneNumber} />
              </div>
            ) : (
              <RestrictedNotice />
            ))}

          {tab === "Documents" && <DocumentsPanel employeeId={id} />}

          {tab === "Salary" && canSeeSalary && <SalaryPanel employeeId={id} />}

          {tab === "Bank Details" && canSeeBank && (
            <BankPanel employeeId={id} isOwn={isOwnProfile} exited={employee.employmentStatus === "Exited"} />
          )}
        </div>
      </Card>
    </PageContainer>
  );
}

function RestrictedNotice() {
  return (
    <p className="text-sm text-slate-500">
      This information is only visible to HR and the employee themselves.
    </p>
  );
}
