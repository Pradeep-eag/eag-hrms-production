export default function Dashboard() {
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

      {/* Dashboard */}
      <section className="max-w-7xl mx-auto px-6 py-8">
        {/* Page Heading */}
        <div className="mb-8">
          <h2 className="text-3xl font-bold text-slate-900">
            Dashboard
          </h2>

          <p className="mt-2 text-slate-500">
            Welcome to the EAG Softwares HRMS.
          </p>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Total Employees */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <p className="text-sm text-slate-500">
              Total Employees
            </p>

            <p className="mt-2 text-3xl font-bold text-slate-900">
              0
            </p>
          </div>

          {/* Departments */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <p className="text-sm text-slate-500">
              Departments
            </p>

            <p className="mt-2 text-3xl font-bold text-slate-900">
              0
            </p>
          </div>

          {/* On Leave */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <p className="text-sm text-slate-500">
              On Leave
            </p>

            <p className="mt-2 text-3xl font-bold text-slate-900">
              0
            </p>
          </div>

          {/* Pending Requests */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <p className="text-sm text-slate-500">
              Pending Requests
            </p>

            <p className="mt-2 text-3xl font-bold text-slate-900">
              0
            </p>
          </div>
        </div>

        {/* HRMS Modules */}
        <div className="mt-8">
          <h3 className="text-xl font-semibold text-slate-900 mb-4">
            HRMS Modules
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Employee Management */}
            <a
              href="/dashboard/employees"
              className="block bg-white rounded-xl border border-slate-200 p-6 shadow-sm hover:shadow-md hover:border-blue-300 transition"
            >
              <h4 className="font-semibold text-lg text-slate-900">
                Employee Management
              </h4>

              <p className="mt-2 text-sm text-slate-500">
                Manage employee records, profiles and organizational details.
              </p>

              <p className="mt-4 text-sm font-medium text-blue-600">
                Manage Employees →
              </p>
            </a>

            {/* Attendance */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition">
              <h4 className="font-semibold text-lg text-slate-900">
                Attendance
              </h4>

              <p className="mt-2 text-sm text-slate-500">
                Track employee attendance and working hours.
              </p>
            </div>

            {/* Leave Management */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition">
              <h4 className="font-semibold text-lg text-slate-900">
                Leave Management
              </h4>

              <p className="mt-2 text-sm text-slate-500">
                Manage leave applications, approvals and leave balances.
              </p>
            </div>

            {/* Payroll */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition">
              <h4 className="font-semibold text-lg text-slate-900">
                Payroll
              </h4>

              <p className="mt-2 text-sm text-slate-500">
                Manage salary and payroll information.
              </p>
            </div>

            {/* Performance */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition">
              <h4 className="font-semibold text-lg text-slate-900">
                Performance
              </h4>

              <p className="mt-2 text-sm text-slate-500">
                Manage employee performance and evaluations.
              </p>
            </div>

            {/* Reports */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition">
              <h4 className="font-semibold text-lg text-slate-900">
                Reports
              </h4>

              <p className="mt-2 text-sm text-slate-500">
                View HR reports and system activity.
              </p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}