"use client";

import { useEffect, useState } from "react";

type Employee = {
  _id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  employmentType: string;
  employmentStatus: string;
  department?: {
    name: string;
  } | null;
  designation?: {
    name: string;
  } | null;
};

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function fetchEmployees() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/employees");

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to fetch employees");
      }

      setEmployees(data.employees || []);
    } catch (error) {
      console.error("Fetch employees error:", error);
      setError("Failed to load employees.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchEmployees();
  }, []);

  const totalEmployees = employees.length;

  const activeEmployees = employees.filter(
    (employee) => employee.employmentStatus === "Active"
  ).length;

  const inactiveEmployees = employees.filter(
    (employee) => employee.employmentStatus !== "Active"
  ).length;

  return (
    <main className="min-h-screen bg-slate-100">
      {/* Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              EAG Softwares
            </h1>

            <p className="text-sm text-slate-500">
              Human Resource Management System
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold">
              SA
            </div>

            <div>
              <p className="text-sm font-semibold text-slate-900">
                Super Admin
              </p>

              <p className="text-xs text-slate-500">
                Administrator
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Page Content */}
      <section className="max-w-7xl mx-auto px-6 py-8">
        {/* Heading */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
          <div>
            <h2 className="text-3xl font-bold text-slate-900">
              Employee Management
            </h2>

            <p className="mt-2 text-slate-500">
              Manage employee records and organizational information.
            </p>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={fetchEmployees}
              disabled={loading}
              className="rounded-lg border border-slate-300 bg-white px-5 py-3 font-semibold text-slate-700 hover:bg-slate-50 transition disabled:opacity-50"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>

            <a
              href="/dashboard/employees/new"
              className="rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 transition"
            >
              + Add Employee
            </a>
          </div>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          {/* Total */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <p className="text-sm text-slate-500">
              Total Employees
            </p>

            <p className="mt-2 text-3xl font-bold text-slate-900">
              {totalEmployees}
            </p>
          </div>

          {/* Active */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <p className="text-sm text-slate-500">
              Active Employees
            </p>

            <p className="mt-2 text-3xl font-bold text-green-600">
              {activeEmployees}
            </p>
          </div>

          {/* Inactive */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <p className="text-sm text-slate-500">
              Inactive Employees
            </p>

            <p className="mt-2 text-3xl font-bold text-red-600">
              {inactiveEmployees}
            </p>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700">
            {error}
          </div>
        )}

        {/* Employee Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200">
            <h3 className="text-lg font-semibold text-slate-900">
              Employee Records
            </h3>
          </div>

          {loading ? (
            <div className="p-10 text-center text-slate-500">
              Loading employees...
            </div>
          ) : employees.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-slate-500">
                No employees found.
              </p>

              <a
                href="/dashboard/employees/new"
                className="inline-block mt-4 rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 transition"
              >
                Add Your First Employee
              </a>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Employee ID
                    </th>

                    <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Employee
                    </th>

                    <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Email
                    </th>

                    <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Department
                    </th>

                    <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Designation
                    </th>

                    <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Employment Type
                    </th>

                    <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Status
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200">
                  {employees.map((employee) => (
                    <tr
                      key={employee._id}
                      className="hover:bg-slate-50 transition"
                    >
                      {/* Employee ID */}
<td className="px-6 py-4">
  <a
    href={`/dashboard/employees/${employee._id}`}
    className="font-medium text-blue-600 hover:text-blue-800 hover:underline"
  >
    {employee.employeeId}
  </a>
</td>

                      {/* Employee Name */}
<td className="px-6 py-4">
  <div>
    <a
      href={`/dashboard/employees/${employee._id}`}
      className="font-semibold text-slate-900 hover:text-blue-600 hover:underline"
    >
      {employee.firstName} {employee.lastName}
    </a>

    <p className="text-sm text-slate-500">
      {employee.phoneNumber}
    </p>
  </div>
</td>

                      {/* Email */}
                      <td className="px-6 py-4 text-sm text-slate-700">
                        {employee.email}
                      </td>

                      {/* Department */}
                      <td className="px-6 py-4 text-sm text-slate-700">
                        {employee.department?.name || "—"}
                      </td>

                      {/* Designation */}
                      <td className="px-6 py-4 text-sm text-slate-700">
                        {employee.designation?.name || "—"}
                      </td>

                      {/* Employment Type */}
                      <td className="px-6 py-4 text-sm text-slate-700">
                        {employee.employmentType}
                      </td>

                      {/* Status */}
                      <td className="px-6 py-4">
                        {employee.employmentStatus === "Active" ? (
                          <span className="inline-flex rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700">
                            {employee.employmentStatus}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}