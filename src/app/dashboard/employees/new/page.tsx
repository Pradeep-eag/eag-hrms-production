"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCan } from "@/components/CurrentUserProvider";
import EmployeeForm, { emptyEmployeeForm } from "@/components/EmployeeForm";
import { Alert, PageContainer, PageHeader } from "@/components/ui";
import { apiFetch } from "@/lib/client-api";

export default function NewEmployeePage() {
  const router = useRouter();
  const can = useCan();

  if (!can("employee.create")) {
    return (
      <PageContainer>
        <Alert tone="error">
          You do not have permission to add employees.{" "}
          <Link href="/dashboard/employees" className="underline">Back to employees</Link>
        </Alert>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <Link href="/dashboard/employees" className="inline-block mb-4 text-sm font-medium text-blue-800 hover:underline">
        ← Back to Employees
      </Link>

      <PageHeader
        title="Add Employee"
        description="Create a new employee record. The employee ID is generated automatically."
      />

      <EmployeeForm
        mode="create"
        initialValues={emptyEmployeeForm}
        submitLabel="Save Employee"
        cancelHref="/dashboard/employees"
        onSubmit={async (values) => {
          // Status is not sent on create: new employees always start as Active
          const { employmentStatus: _status, ...payload } = values;
          void _status;

          const data = await apiFetch<{ employee: { _id: string } }>("/api/employees", {
            method: "POST",
            body: JSON.stringify(payload),
          });

          router.push(`/dashboard/employees/${data.employee._id}`);
        }}
      />
    </PageContainer>
  );
}
