"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useCan } from "@/components/CurrentUserProvider";
import EmployeeForm, { type EmployeeFormValues } from "@/components/EmployeeForm";
import { Alert, PageContainer, PageHeader, toDateInput } from "@/components/ui";
import { apiFetch } from "@/lib/client-api";
import type { EmployeeDetail } from "@/types/employee";

function toFormValues(employee: EmployeeDetail): EmployeeFormValues {
  return {
    firstName: employee.firstName,
    lastName: employee.lastName,
    email: employee.email ?? "",
    phoneNumber: employee.phoneNumber ?? "",
    personalEmail: employee.personalEmail ?? "",
    gender: employee.gender ?? "",
    dateOfBirth: toDateInput(employee.dateOfBirth),
    address: employee.address ?? "",
    dateOfJoining: toDateInput(employee.dateOfJoining),
    employmentType: employee.employmentType ?? "",
    employmentStatus: employee.employmentStatus,
    workLocation: employee.workLocation ?? "",
    department: employee.department?._id ?? "",
    designation: employee.designation?._id ?? "",
    reportingManager: employee.reportingManager?._id ?? "",
    emergencyContact: {
      contactName: employee.emergencyContact?.contactName ?? "",
      relationship: employee.emergencyContact?.relationship ?? "",
      phoneNumber: employee.emergencyContact?.phoneNumber ?? "",
      alternatePhoneNumber: employee.emergencyContact?.alternatePhoneNumber ?? "",
    },
  };
}

export default function EditEmployeePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const can = useCan();

  const [employee, setEmployee] = useState<EmployeeDetail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<{ employee: EmployeeDetail }>(`/api/employees/${id}`)
      .then((data) => setEmployee(data.employee))
      .catch((err) => setError(err.message));
  }, [id]);

  const profileHref = `/dashboard/employees/${id}`;

  if (!can("employee.update")) {
    return (
      <PageContainer>
        <Alert tone="error">
          You do not have permission to edit employees.{" "}
          <Link href={profileHref} className="underline">Back to profile</Link>
        </Alert>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <Link href={profileHref} className="inline-block mb-4 text-sm font-medium text-blue-800 hover:underline">
        ← Back to Profile
      </Link>

      <PageHeader
        title={employee ? `Edit ${employee.firstName} ${employee.lastName}` : "Edit Employee"}
        description={employee ? `Employee ID: ${employee.employeeId}` : undefined}
      />

      {error ? (
        <Alert tone="error">{error}</Alert>
      ) : !employee ? (
        <p className="text-slate-500">Loading...</p>
      ) : (
        <EmployeeForm
          mode="edit"
          employeeId={id}
          initialValues={toFormValues(employee)}
          currentSelections={{
            department: employee.department,
            designation: employee.designation,
            reportingManager: employee.reportingManager,
          }}
          canChangeStatus={can("employee.exit")}
          submitLabel="Save Changes"
          cancelHref={profileHref}
          onSubmit={async (values) => {
            const payload: Partial<EmployeeFormValues> = { ...values };
            if (!can("employee.exit")) delete payload.employmentStatus;

            await apiFetch(`/api/employees/${id}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            });

            router.push(profileHref);
            router.refresh();
          }}
        />
      )}
    </PageContainer>
  );
}
