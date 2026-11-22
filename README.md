# EAG Softwares HRMS

Internal Human Resource Management System for EAG Softwares. It manages existing
employees from joining to exit (it is not a recruitment system).

**Stack:** Next.js 16 (App Router, Route Handlers for the backend), React 19,
TypeScript, Tailwind CSS 4, MongoDB Atlas with Mongoose, JWT in an httpOnly cookie.

## Setup

Requires **Node.js 20.9 or newer** and access to the team's MongoDB Atlas cluster.

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env.local` and fill in the values (never commit `.env.local`):
   - `MONGODB_URI`: the Atlas connection string
   - `JWT_SECRET`: a long random string (the file shows a command that makes one)
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD`: only needed for step 4
3. In MongoDB Atlas → Security → Network Access, allow your current IP address.
   If the app shows "Internal server error" on login, this is the first thing to check.
4. First time only, create the Super Admin: `npm run create-admin`
5. Run `npm run dev` and open http://localhost:3000
   (pages compile on first visit in dev mode; `npm run build && npm start` is much faster)

Other commands: `npm test` (unit tests), `npm run lint`.

**Email (optional).** To send leave request emails, fill in `SMTP_HOST`,
`SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` and `APP_URL` in `.env.local`
(see `.env.example`; for Gmail use an App Password, not the normal password)
and restart the server. Without them the app works normally and writes each
email to the server log instead of sending it.

## Project structure

```
src/
  app/
    page.tsx                  Login
    dashboard/                Protected pages (shared layout with sidebar)
      employees/              List, add, profile (tabs), edit
      departments/            Manage departments
      designations/           Manage designations
    api/
      auth/login | logout | me
      employees, employees/[id]
      departments, departments/[id]
      designations, designations/[id]
  components/                 Shared UI (layout shell, forms, cards, badges)
  lib/
    permissions.ts            Roles and the permissions each role has
    session.ts                getSessionUser() and authorize() for route handlers
    validation.ts             Server-side input validation
    employee-access.ts        Which employees a user may see (all / team / self)
  models/                     Mongoose schemas
  proxy.ts                    Redirects logged-out users away from /dashboard
```

## Roles

| Role | In short |
|---|---|
| Super Admin | Everything, including HR and Super Admin logins |
| HR | All employees, documents, attendance, leave, payroll, performance, logins (except HR / Super Admin) |
| Manager | Their direct reports: records (no personal fields), attendance and leave approvals, goals, formal performance reviews |
| Team Manager | A team lead below Manager: sees their direct reports' records, attendance, leave and goals and gives goal remarks, but does not approve leave or attendance corrections and does not write formal reviews |
| Employee | Their own records only |

Permissions per role are in `src/lib/permissions.ts`; add a role there and it
is picked up by logins, the API and the screens.

## Bulk upload

**Employees → Bulk Upload** has three options:

- **Employee Data**: import new employees from Excel/CSV (Employee ID, first and last name).
- **Update Employee Details**: download every employee's current details as
  Excel, fill in or correct cells (email, phone, gender, dates, department,
  designation, reporting manager, emergency contact...), upload it, check the
  preview of what will change, then apply. Rows are matched by Employee ID and
  empty cells change nothing. The same checks as the Edit page apply (valid
  values, no duplicate emails, login email follows the official email).
  Column definitions: `src/lib/employee-sheet.ts`.
- **Employee Documents**: upload a document for an employee.

## Security model

- Every API route calls `authorize([...permissions])` on the server. Hiding a
  button in the UI is never the only protection.
- HR and Super Admin see all employees. Managers see their direct reports, without
  personal fields like address, date of birth or emergency contact. Employees see
  only their own record.
- Employees are never hard-deleted. `DELETE /api/employees/:id` marks them as
  Exited and keeps the record.
- Departments and designations are deactivated, not deleted.

## API

| Method | Path | Permission |
|---|---|---|
| POST | /api/auth/login | public |
| POST | /api/auth/logout | public |
| GET | /api/auth/me | logged in |
| POST | /api/auth/change-password | logged in (own password) |
| GET / POST | /api/users | user.manage (create a login for an employee) |
| PUT | /api/users/:id | user.manage (role, active, reset password) |
| GET | /api/employees?q=&department=&designation=&status=&page=&limit= | employee.read.* (scoped) |
| POST | /api/employees | employee.create |
| POST | /api/employees/bulk | employee.create (import new employees: ID and name) |
| GET / POST | /api/employees/bulk-update { rows, apply } | employee.update + employee.read.all (download current details / preview / apply) |
| GET | /api/employees/:id | employee.read.* (scoped) |
| PUT | /api/employees/:id | employee.update (status needs employee.exit) |
| DELETE | /api/employees/:id | employee.exit (marks as Exited) |
| GET / POST | /api/departments | department.read / department.manage |
| GET / PUT | /api/departments/:id | department.read / department.manage |
| GET / POST | /api/designations | designation.read / designation.manage |
| GET / PUT | /api/designations/:id | designation.read / designation.manage |
| GET | /api/employees/:id/documents | document.read.all, or document.read.self for own record |
| POST | /api/employees/:id/documents | document.manage, or document.upload.self for own record |
| GET | /api/documents/:id?download=1 | same as listing |
| DELETE | /api/documents/:id | document.manage |
| GET / PUT | /api/employees/:id/bank | bank.manage, or bank.self for own record |
| POST | /api/employees/:id/bank/verify | bank.manage (never own) |

**Bank details** (profile → Bank Details tab): account holder name, bank name,
account number (entered twice), IFSC, branch and account type. Visible only to
HR, the Super Admin and the employee; managers never see them, and employees
see their own number masked. Changes made by an employee (or by HR to their
own account) are **Pending** until another HR user verifies them; HR's entries
for others are verified straight away. A replaced account is kept in the
history with only its last 4 digits. HR can also fill bank details for many
employees through the bulk details spreadsheet (bank columns). Payroll still
keeps its own bank fields for now.

Documents are stored in MongoDB GridFS (bucket `documents`). Only PDF, JPG and
PNG up to 2 MB are accepted, and the type is checked from the file's bytes, not
its name. Managers cannot see their team's documents (they contain PAN/Aadhaar).

| Method | Path | Permission |
|---|---|---|
| POST | /api/attendance/check-in, /api/attendance/check-out | attendance.mark (own record, today) |
| GET | /api/attendance?employee=&q=&month=&from=&to=&status=&page= | attendance.read (scoped like employees) |
| GET | /api/attendance?format=csv&... | attendance.manage |
| GET / POST | /api/attendance/corrections (?mine=1) | review list: attendance.correction.review; create: attendance.mark (own) or attendance.manage (for an employee) |
| PUT | /api/attendance/corrections/:id | attendance.correction.review (not own requests) |

Attendance never changes directly: every change (an employee's correction or
an HR edit) becomes a request in Correction Requests and is applied only when
approved. Nobody approves a request about their own attendance.
Attendance dates are India time (IST). HR sees everyone, managers see and
review their team, employees see only their own records.

| Method | Path | Permission |
|---|---|---|
| GET / POST | /api/leaves (?mine=1&status=&q=&year=) | leave.read (scoped) / leave.apply (own) |
| GET | /api/leaves/balance?employee=&year= | leave.read (scoped) |
| PUT | /api/leaves/:id/approve, /api/leaves/:id/reject | leave.review (not own requests) |
| PUT | /api/leaves/:id/cancel | leave.apply (own; pending, or approved and not started) |
| GET / POST | /api/leave-types, PUT /api/leave-types/:id | logged in / leave.type.manage |
| GET / POST | /api/holidays, PUT / DELETE /api/holidays/:id | logged in / holiday.manage |

Logins are created from **User Accounts** for an existing employee; the app
generates a temporary password that is shown once. A login can also be created
from the employee's profile (**Login Access**). HR manages Employee, Team Manager
and Manager logins; only the Super Admin manages HR and Super Admin logins.
Everyone can change their password under **My Account** (click your name).
The login email is the employee's official email: changing it on the employee
record changes the login too, with the same password and without signing them
out. Only the Super Admin can change the email of an HR or Super Admin login.

Leave counts working days only (weekends and company holidays are skipped),
except types set to count calendar days (maternity). Pending requests reserve
balance. Approving marks the days as "Leave" in attendance; cancelling an
approved leave removes them again.

**Leave policy (EAG Leave Policy 2026).** `npm run apply-leave-policy` sets the
leave types to the policy (safe to run again): Earned 15, Sick 12, Maternity 26
weeks, Maternity (Adoption) 12 weeks, Paternity 3, Paternity (Adoption) 3,
Single-father Parental 3 weeks, Bereavement 2 and unpaid Loss of Pay. Each type
carries rule settings that HR can change on the Leave Types page, enforced when
applying (`src/lib/leave-policy.ts`):

| Rule | Example |
|---|---|
| Pro-rata for new joiners (months left, counting the joining month) | Joined in July → 8 of 15 Earned days |
| Carry forward, capped at each year end | Up to 10 Earned days into next year |
| Count calendar days, may run into next year | Maternity 182 days |
| Only for one gender (needs gender on the employee record) | Maternity: female, Paternity: male |
| Minimum service before the leave starts | Sick 90 days, Maternity 80 days |
| Times per career, shared by a group | Maternity + adoption: 2 in total |
| Last resort: only when Earned Leave is used up | Loss of Pay |
| Notice days and certificate (reminders, not blocks) | Earned 7 days' notice; Sick over 3 days |

Leave types an employee can never take are hidden from them.

**One person per team per day.** A team is everyone with the same reporting
manager. If a teammate already has pending or approved leave on any of the same
working days, a later application is refused with a message naming the dates and
asking the person to apply for some other day (first come, first served).
Cancelled and rejected leave do not hold the day; employees without a reporting
manager are not limited. Other policy points that are about people rather than
software (out-of-office messages, work from home) are left to managers.

When someone applies for leave, an email goes to the person who reviews it:
their reporting manager if that manager can approve leave, otherwise HR (no
manager, or a Team Manager who cannot approve), or the Super Admin if there is
no HR login yet. When HR applies, it goes to their reporting manager (set one on
the HR person's employee record), or to the Super Admin, never to other HR
users. The email is sent after the response, so a mail problem never
blocks the application.

| Method | Path | Permission |
|---|---|---|
| GET / POST | /api/employees/:id/salary | read: payroll.manage, or payroll.read.self for own record / create: payroll.manage, not own |
| POST | /api/payroll/run { month } | payroll.manage (creates or refreshes Draft payslips) |
| POST | /api/payroll/publish { month } | payroll.manage (Draft → Published, final) |
| GET | /api/payroll?month=&q=&status= (&format=csv) | payroll.manage |
| GET | /api/payroll?mine=1 | payroll.read.self (own published payslips) |
| GET | /api/payroll/:id/pdf (?download=1) | payroll.manage, or own published payslip |
| DELETE | /api/payroll/:id | payroll.manage (drafts only) |

**Payroll.** A salary is a structure of basic pay, allowances and deductions,
plus payment details, from an effective date. A revision adds a new record, so
the history is kept. Running payroll for a month creates Draft payslips, with loss
of pay for days marked Absent, approved unpaid leave (leave types have a
"Paid leave" setting) and working days before joining. HR checks the drafts,
re-runs after any fixes, then publishes. Published payslips are final, and
employees can view or download them as PDFs. Salary is visible only to HR, the
Super Admin and the employee themselves (managers never see their team's pay).
Employees see their bank account masked, and nobody can change their own salary.

| Method | Path | Permission |
|---|---|---|
| GET | /api/performance/daily-goals (?mine=1) | goal.read.all (everyone) / goal.read.team (team + self) / goal.submit.self (own) |
| POST | /api/performance/daily-goals | performance.goal.submit.self (own goal) |
| PATCH | /api/performance/daily-goals/:id | performance.goal.submit.self (mark own goal completed) |
| PUT | /api/performance/daily-goals/:id/remark { remark } | performance.goal.review (team members only, not own; empty removes) |
| GET / POST / PATCH | /api/performance/employee-feedback | employee feedback to HR |
| GET / POST | /api/performance/reviews (?mine=1&status=&employee=) | performance.review.write (reviews I write) / performance.review.read.self (my shared reviews) |
| GET / PUT / DELETE | /api/performance/reviews/:id | write: Drafts only, within scope, never own |
| POST | /api/performance/reviews/:id/share | performance.review.write (needs rating + manager feedback) |
| POST | /api/performance/reviews/:id/acknowledge { employeeFeedback } | the reviewed employee only |

**Performance.** Everyone tracks daily goals. Managers see their direct reports'
goals and can add a remark on each, which the employee sees on their goal. HR
and the Super Admin see all goals and remarks.

**Performance reviews** cover a review period with goals, KPIs (target, result,
rating), manager feedback, overall comments and an overall rating from 1 to 5.
HR can review anyone, and a manager can review their direct reports; nobody
reviews themselves. A review is a Draft (only reviewers see it) until it is
shared. The employee then sees it, adds their own feedback and acknowledges it,
after which it is final. Shared reviews cannot be edited or deleted.

The **Dashboard** adapts to the role. Everyone with an employee record sees
*My Day* (today's attendance, leave days left, open requests, next holiday), their
leave balance and upcoming holidays. Reviewers see how many leave and correction
requests are waiting for them. HR and Super Admin also see today's company-wide
attendance, who is on leave today, and headcount.
