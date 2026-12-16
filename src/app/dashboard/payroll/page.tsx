"use client";

import { useCan, useCurrentUser } from "@/components/CurrentUserProvider";
import { Card, PageContainer, PageHeader } from "@/components/ui";
import MyPayslips from "@/components/payroll/MyPayslips";
import PayrollAdmin from "@/components/payroll/PayrollAdmin";
import SalaryPanel from "@/components/payroll/SalaryPanel";

// Payroll staff run monthly payroll; everyone sees their own salary and payslips
export default function PayrollPage() {
  const can = useCan();
  const me = useCurrentUser();
  const isPayroll = can("payroll.manage");

  return (
    <PageContainer>
      <PageHeader
        title="Payroll"
        description={isPayroll ? "Run monthly payroll, check drafts and publish payslips." : "Your salary and payslips."}
      />
      <div className="space-y-6">
        {isPayroll && <PayrollAdmin />}
        {me.employeeId && (
          <>
            {!isPayroll && (
              <Card title="My Salary">
                <div className="p-5"><SalaryPanel employeeId={me.employeeId} /></div>
              </Card>
            )}
            <MyPayslips />
          </>
        )}
      </div>
    </PageContainer>
  );
}
