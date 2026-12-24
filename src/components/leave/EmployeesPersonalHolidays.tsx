"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Alert, Card, EmptyState } from "@/components/ui";

type PersonalHolidayEntry = {
  date: string;
  name: string;
};

type EmployeeHoliday = {
  _id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  employmentStatus: string;
  holidays: PersonalHolidayEntry[];
};

type Response = {
  employees: EmployeeHoliday[];
};

function formatDate(date: string) {
  const [year, month, day] = date.split("-");

  if (!year || !month || !day) {
    return date;
  }

  return `${day}-${month}-${year.slice(-2)}`;
}

export default function EmployeesPersonalHolidays() {
  const [employees, setEmployees] = useState<EmployeeHoliday[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [expandedEmployee, setExpandedEmployee] = useState<string | null>(
    null
  );

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/personal-holidays/employees", {
        cache: "no-store",
      });

      const result = (await response.json()) as Response & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to load employees' personal holidays."
        );
      }

      setEmployees(result.employees ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load employees' personal holidays."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEmployees();
  }, [loadEmployees]);

  const filteredEmployees = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) {
      return employees;
    }

    return employees.filter((employee) => {
      const fullName =
        `${employee.firstName} ${employee.lastName}`.toLowerCase();

      return (
        fullName.includes(query) ||
        employee.employeeId.toLowerCase().includes(query)
      );
    });
  }, [employees, search]);

  const totalEmployees = employees.length;

  const employeesWithHolidays = employees.filter(
    (employee) => employee.holidays.length > 0
  ).length;

  const totalHolidays = employees.reduce(
    (total, employee) => total + employee.holidays.length,
    0
  );

  if (loading && employees.length === 0) {
    return (
      <Card title="Employees' Personal Holidays">
        <div className="p-5 text-sm text-slate-500">
          Loading employees' personal holidays...
        </div>
      </Card>
    );
  }

  if (error && employees.length === 0) {
    return (
      <Alert tone="error">
        <div className="space-y-3">
          <p>{error}</p>

          <button
            type="button"
            onClick={() => void loadEmployees()}
            disabled={loading}
            className="text-sm font-semibold underline disabled:opacity-50"
          >
            Retry
          </button>
        </div>
      </Alert>
    );
  }

  return (
    <Card>
      <div className="space-y-7 p-6 sm:p-8 lg:p-10">
        {/* Heading and refresh */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Employees' Personal Holidays
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              View the personal holiday lists uploaded by employees.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadEmployees()}
            disabled={loading}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <p className="text-sm text-slate-500">
              Total Employees
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
              {totalEmployees}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <p className="text-sm text-slate-500">
              Employees with Holidays
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
              {employeesWithHolidays}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <p className="text-sm text-slate-500">
              Total Personal Holidays
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
              {totalHolidays}
            </p>
          </div>
        </div>

        {/* Employee search */}
        <div>
          <label
            htmlFor="employee-holiday-search"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Search Employee
          </label>

          <input
            id="employee-holiday-search"
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setExpandedEmployee(null);
            }}
            placeholder="Enter employee name or Employee ID..."
            className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />

          <p className="mt-2 text-xs text-slate-500">
            Showing {filteredEmployees.length} of {totalEmployees} employees
          </p>
        </div>

        {error && (
          <Alert tone="error">
            {error}
          </Alert>
        )}

        {/* Employee directory */}
        {employees.length === 0 ? (
          <EmptyState>
            No employees found.
          </EmptyState>
        ) : filteredEmployees.length === 0 ? (
          <EmptyState>
            No employees match your search. Try another name or Employee ID.
          </EmptyState>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200">
            {/* Directory headings */}
            <div className="hidden grid-cols-[minmax(280px,2fr)_minmax(150px,1fr)_minmax(140px,1fr)_90px] gap-6 bg-slate-50 px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-500 md:grid">
              <span>Employee</span>
              <span>Employment Status</span>
              <span>Personal Holidays</span>
              <span className="text-right">Details</span>
            </div>

            <div className="divide-y divide-slate-200">
              {filteredEmployees.map((employee) => {
                const isExpanded = expandedEmployee === employee._id;

                const holidays = [...employee.holidays].sort((a, b) =>
                  a.date.localeCompare(b.date)
                );

                const fullName =
                  `${employee.firstName} ${employee.lastName}`.trim();

                return (
                  <div key={employee._id}>
                    {/* Employee information row */}
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={`employee-holidays-${employee._id}`}
                      onClick={() =>
                        setExpandedEmployee(
                          isExpanded ? null : employee._id
                        )
                      }
                      className="grid w-full grid-cols-1 items-center gap-5 px-6 py-6 text-left transition hover:bg-slate-50 md:grid-cols-[minmax(280px,2fr)_minmax(150px,1fr)_minmax(140px,1fr)_90px] md:gap-6"
                    >
                      <div className="min-w-0">
                        <span className="block whitespace-normal break-words text-base font-semibold leading-7 text-slate-900">
                          {fullName || "Unnamed Employee"}
                        </span>

                        <span className="mt-2 block text-sm leading-6 text-slate-500">
                          Employee ID: {employee.employeeId}
                        </span>
                      </div>

                      <div>
                        <span className="mb-2 block text-xs text-slate-400 md:hidden">
                          Employment Status
                        </span>

                        <span className="inline-flex rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">
                          {employee.employmentStatus || "Not specified"}
                        </span>
                      </div>

                      <div>
                        <span className="mb-2 block text-xs text-slate-400 md:hidden">
                          Personal Holidays
                        </span>

                        <span className="text-sm font-medium tabular-nums text-slate-700">
                          {holidays.length}{" "}
                          {holidays.length === 1 ? "Holiday" : "Holidays"}
                        </span>
                      </div>

                      <div className="flex items-center justify-start gap-2 text-sm font-semibold text-blue-700 md:justify-end">
                        {isExpanded ? "Hide" : "View"}

                        <span aria-hidden="true" className="text-base">
                          {isExpanded ? "−" : "+"}
                        </span>
                      </div>
                    </button>

                    {/* Expanded holiday details */}
                    {isExpanded && (
                      <div
                        id={`employee-holidays-${employee._id}`}
                        className="border-t border-slate-100 bg-slate-50 px-6 py-5"
                      >
                        <div className="mb-4">
                          <h3 className="text-base font-semibold text-slate-800">
                            {fullName}'s Personal Holidays
                          </h3>

                          <p className="mt-2 text-sm text-slate-500">
                            Employee ID: {employee.employeeId}
                          </p>
                        </div>

                        {holidays.length === 0 ? (
                          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-center">
                            <p className="text-sm font-medium text-slate-700">
                              No personal holidays uploaded.
                            </p>

                            <p className="mt-2 text-xs text-slate-500">
                              This employee has not uploaded a personal holiday list.
                            </p>
                          </div>
                        ) : (
                          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                            <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-4 border-b border-slate-200 bg-slate-100 px-5 py-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
                              <span>Holiday Name</span>
                              <span className="text-right">Date</span>
                            </div>

                            <div className="divide-y divide-slate-100">
                              {holidays.map((holiday, index) => (
                                <div
                                  key={`${holiday.date}-${index}`}
                                  className="grid grid-cols-[minmax(0,1fr)_110px] gap-4 px-5 py-4 text-sm"
                                >
                                  <span className="break-words font-medium leading-6 text-slate-800">
                                    {holiday.name}
                                  </span>

                                  <span className="text-right font-medium tabular-nums text-slate-600">
                                    {formatDate(holiday.date)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}