
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useCan } from "@/components/CurrentUserProvider";
import type { Option } from "@/lib/client-api";
import { useApiData } from "@/lib/use-api-data";
import {
  Alert,
  Card,
  PageContainer,
  PageHeader,
  StatusBadge,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui";

type EmployeeRow = {
  _id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email?: string;
  phoneNumber?: string;
  employmentType?: string;
  employmentStatus: string;
  department?: { name: string } | null;
  designation?: { name: string } | null;
};

type ListResponse = {
  employees: EmployeeRow[];
  total: number;
  page: number;
  limit: number;
};

const PAGE_SIZE = 20;

export default function EmployeesPage() {
  const can = useCan();

  const [page, setPage] = useState(1);

  // Filters
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [department, setDepartment] = useState("");
  const [designation, setDesignation] = useState("");
  const [status, setStatus] = useState("");

  // Wait until the user stops typing before searching
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);

    return () => clearTimeout(timer);
  }, [search]);

  // Changing a filter always returns to page 1
  function changeFilter(setter: (value: string) => void) {
    return (event: React.ChangeEvent<HTMLSelectElement>) => {
      setter(event.target.value);
      setPage(1);
    };
  }

  const params = new URLSearchParams({
    page: String(page),
    limit: String(PAGE_SIZE),
  });

  if (debouncedSearch) params.set("q", debouncedSearch);
  if (department) params.set("department", department);
  if (designation) params.set("designation", designation);
  if (status) params.set("status", status);

  const { data, error, loading, reload } =
    useApiData<ListResponse>(`/api/employees?${params}`);

  const departments =
    useApiData<{ items: Option[] }>("/api/departments").data?.items ?? [];

  const designations =
    useApiData<{ items: Option[] }>("/api/designations").data?.items ?? [];

  const employees = data?.employees ?? [];
  const total = data?.total ?? 0;

  const hasFilters = Boolean(
    search || department || designation || status
  );

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function clearFilters() {
    setSearch("");
    setDebouncedSearch("");
    setDepartment("");
    setDesignation("");
    setStatus("");
    setPage(1);
  }

  return (
    <PageContainer>
      <PageHeader
        title="Employees"
        description="Manage employee records and organisational information."
        actions={
          <>
            <button
              type="button"
              onClick={reload}
              disabled={loading}
              className={secondaryButtonClass}
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>

            {can("employee.create") && (
              <>
                <Link
                  href="/dashboard/employees/bulk"
                  className={secondaryButtonClass}
                >
                  Bulk Upload
                </Link>

                <Link
                  href="/dashboard/employees/new"
                  className={primaryButtonClass}
                >
                  + Add Employee
                </Link>
              </>
            )}
          </>
        }
      />

      {/* Filters */}
      <Card className="mb-6">
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, ID or email"
            aria-label="Search employees"
            className={`${inputClass} lg:col-span-2`}
          />

          <select
            value={department}
            onChange={changeFilter(setDepartment)}
            aria-label="Filter by department"
            className={inputClass}
          >
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            value={designation}
            onChange={changeFilter(setDesignation)}
            aria-label="Filter by designation"
            className={inputClass}
          >
            <option value="">All designations</option>
            {designations.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={changeFilter(setStatus)}
            aria-label="Filter by status"
            className={inputClass}
          >
            <option value="">All statuses</option>
            <option value="Active">Active</option>
            <option value="On Notice Period">On Notice Period</option>
            <option value="Exited">Exited</option>
          </select>
        </div>
      </Card>

      {error && (
        <div className="mb-6">
          <Alert tone="error">{error}</Alert>
        </div>
      )}

      <Card
        title={`Employee Records${loading ? "" : ` (${total})`}`}
        actions={
          hasFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="text-sm font-medium text-blue-800 hover:underline"
            >
              Clear filters
            </button>
          ) : undefined
        }
      >
        {loading && employees.length === 0 ? (
          <p className="p-10 text-center text-slate-500">
            Loading employees...
          </p>
        ) : employees.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-slate-500">
              {hasFilters
                ? "No employees match these filters."
                : "No employees found."}
            </p>

            {!hasFilters && can("employee.create") && (
              <Link
                href="/dashboard/employees/new"
                className={`${primaryButtonClass} mt-4`}
              >
                Add your first employee
              </Link>
            )}
          </div>
        ) : (
          <div
            className={`overflow-x-auto ${
              loading ? "opacity-60" : ""
            }`}
          >
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  {[
                    "Employee ID",
                    "Employee",
                    "Email",
                    "Department",
                    "Designation",
                    "Type",
                    "Status",
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200">
                {employees.map((employee) => (
                  <tr
                    key={employee._id}
                    className="hover:bg-slate-50 transition"
                  >
                    <td className="px-6 py-4">
                      <Link
                        href={`/dashboard/employees/${employee._id}`}
                        className="font-medium text-blue-800 hover:text-blue-800 hover:underline"
                      >
                        {employee.employeeId}
                      </Link>
                    </td>

                    <td className="px-6 py-4">
                      <Link
                        href={`/dashboard/employees/${employee._id}`}
                        className="font-semibold text-slate-900 hover:text-blue-800 hover:underline whitespace-nowrap"
                      >
                        {employee.firstName} {employee.lastName}
                      </Link>

                      <p className="text-sm text-slate-500">
                        {employee.phoneNumber || "—"}
                      </p>
                    </td>

                    <td className="px-6 py-4 text-sm text-slate-700">
                      {employee.email || "—"}
                    </td>

                    <td className="px-6 py-4 text-sm text-slate-700">
                      {employee.department?.name || "—"}
                    </td>

                    <td className="px-6 py-4 text-sm text-slate-700">
                      {employee.designation?.name || "—"}
                    </td>

                    <td className="px-6 py-4 text-sm text-slate-700 whitespace-nowrap">
                      {employee.employmentType || "—"}
                    </td>

                    <td className="px-6 py-4">
                      <StatusBadge status={employee.employmentStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between text-sm">
            <span className="text-slate-500">
              Page {page} of {totalPages}
            </span>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => p - 1)}
                disabled={page <= 1 || loading}
                className={secondaryButtonClass}
              >
                Previous
              </button>

              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                disabled={page >= totalPages || loading}
                className={secondaryButtonClass}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </Card>
    </PageContainer>
  );
}
