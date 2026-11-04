"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

type Employee = {
  _id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  personalEmail?: string;
  gender?: string;
  dateOfBirth?: string;
  address?: string;
  dateOfJoining: string;
  employmentType: string;
  employmentStatus: string;
  workLocation?: string;
  department?: {
    name: string;
  } | null;
  designation?: {
    name: string;
  } | null;
  emergencyContact?: {
    contactName?: string;
    relationship?: string;
    phoneNumber?: string;
    alternatePhoneNumber?: string;
  };
};

export default function EmployeeProfilePage() {
  const params = useParams();
  const employeeId = params.id as string;

  const [employee, setEmployee] = useState<Employee | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchEmployee() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          `/api/employees/${employeeId}`
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Failed to fetch employee"
          );
        }

        setEmployee(data.employee);
      } catch (error) {
        console.error("Fetch employee error:", error);
        setError("Failed to load employee details.");
      } finally {
        setLoading(false);
      }
    }

    if (employeeId) {
      fetchEmployee();
    }
  }, [employeeId]);

  function formatDate(date?: string) {
    if (!date) return "—";

    return new Date(date).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-100">
        <div className="max-w-7xl mx-auto px-6 py-12 text-center">
          <p className="text-slate-500">
            Loading employee profile...
          </p>
        </div>
      </main>
    );
  }

  if (error || !employee) {
    return (
      <main className="min-h-screen bg-slate-100">
        <div className="max-w-7xl mx-auto px-6 py-12">
          <div className="bg-white rounded-xl border border-red-200 p-8 text-center">
            <h2 className="text-xl font-semibold text-red-700">
              Employee Not Found
            </h2>

            <p className="mt-2 text-slate-500">
              {error || "The requested employee could not be found."}
            </p>

            <a
              href="/dashboard/employees"
              className="inline-block mt-6 rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 transition"
            >
              Back to Employees
            </a>
          </div>
        </div>
      </main>
    );
  }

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

      {/* Profile */}
      <section className="max-w-7xl mx-auto px-6 py-8">
        {/* Back Button */}
        <a
          href="/dashboard/employees"
          className="inline-flex items-center text-sm font-medium text-blue-600 hover:text-blue-700 mb-6"
        >
          ← Back to Employees
        </a>

        {/* Profile Header */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          <div className="flex flex-col md:flex-row md:items-center gap-5">
            <div className="w-20 h-20 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-2xl font-bold">
              {employee.firstName.charAt(0)}
              {employee.lastName.charAt(0)}
            </div>

            <div className="flex-1">
              <h2 className="text-3xl font-bold text-slate-900">
                {employee.firstName} {employee.lastName}
              </h2>

              <p className="mt-1 text-slate-500">
                {employee.designation?.name || "Designation not assigned"}
              </p>

              <p className="mt-1 text-sm text-slate-500">
                Employee ID: {employee.employeeId}
              </p>
            </div>

            <div>
              {employee.employmentStatus === "Active" ? (
                <span className="inline-flex rounded-full bg-green-100 px-4 py-2 text-sm font-semibold text-green-700">
                  Active
                </span>
              ) : (
                <span className="inline-flex rounded-full bg-red-100 px-4 py-2 text-sm font-semibold text-red-700">
                  {employee.employmentStatus}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Personal Information */}
        <div className="mt-6 bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          <h3 className="text-xl font-semibold text-slate-900 mb-6">
            Personal Information
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div>
              <p className="text-sm text-slate-500">
                Full Name
              </p>

              <p className="mt-1 font-medium text-slate-900">
                {employee.firstName} {employee.lastName}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">
                Official Email
              </p>

              <p className="mt-1 font-medium text-slate-900">
                {employee.email}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">
                Phone Number
              </p>

              <p className="mt-1 font-medium text-slate-900">
                {employee.phoneNumber}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">
                Personal Email
              </p>

              <p className="mt-1 font-medium text-slate-900">
                {employee.personalEmail || "—"}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">
                Gender
              </p>

              <p className="mt-1 font-medium text-slate-900">
                {employee.gender || "—"}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">
                Date of Birth
              </p>

              <p className="mt-1 font-medium text-slate-900">
                {formatDate(employee.dateOfBirth)}
              </p>
            </div>

            <div className="md:col-span-2 lg:col-span-3">
              <p className="text-sm text-slate-500">
                Address
              </p>

              <p className="mt-1 font-medium text-slate-900">
                {employee.address || "—"}
              </p>
            </div>
          </div>
        </div>

        {/* Employment Information */}
        <div className="mt-6 bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          <h3 className="text-xl font-semibold text-slate-900 mb-6">
            Employment Information
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div>
              <p className="text-sm text-slate-500">
                Employee ID
              </p>

              <p className="mt-1 font-medium text-slate-900">
                {employee.employeeId}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">
                Department
              </p>

              <p className="mt-1 font-medium text-slate-900">
                {employee.department?.name || "Not assigned"}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">
                Designation
              </p>

              <p className="mt-1 font-medium text-slate-900">
                {employee.designation?.name || "Not assigned"}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">
                Date of Joining
              </p>

              <p className="mt-1 font-medium text-slate-900">
                {formatDate(employee.dateOfJoining)}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">
                Employment Type
              </p>

              <p className="mt-1 font-medium text-slate-900">
                {employee.employmentType}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">
                Work Location
              </p>

              <p className="mt-1 font-medium text-slate-900">
                {employee.workLocation || "—"}
              </p>
            </div>
          </div>
        </div>

        {/* Emergency Contact */}
        <div className="mt-6 bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          <h3 className="text-xl font-semibold text-slate-900 mb-6">
            Emergency Contact
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-sm text-slate-500">
                Contact Name
              </p>

              <p className="mt-1 font-medium text-slate-900">
                {employee.emergencyContact?.contactName || "—"}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">
                Relationship
              </p>

              <p className="mt-1 font-medium text-slate-900">
                {employee.emergencyContact?.relationship || "—"}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">
                Phone Number
              </p>

              <p className="mt-1 font-medium text-slate-900">
                {employee.emergencyContact?.phoneNumber || "—"}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">
                Alternate Phone
              </p>

              <p className="mt-1 font-medium text-slate-900">
                {employee.emergencyContact?.alternatePhoneNumber || "—"}
              </p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}