import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError } from "@/lib/api";
import { payslipPdf } from "@/lib/payslip-pdf";
import Payslip from "@/models/Payslip";

type RouteContext = { params: Promise<{ id: string }> };

// GET /api/payroll/:id/pdf  (?download=1 saves the file instead of opening it)
// Payroll staff can open any payslip (drafts too, to check them);
// an employee only their own published ones.
export async function GET(request: Request, context: RouteContext) {
  const auth = await authorize(["payroll.manage", "payroll.read.self"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Payslip not found", 404);

    await connectDB();
    const payslip = await Payslip.findById(id).lean();
    const isPayroll = auth.user.permissions.includes("payroll.manage");
    const isOwnPublished =
      payslip?.status === "Published" && auth.user.employeeId === String(payslip.employee);

    // Same 404 for "missing" and "not yours", so IDs cannot be probed
    if (!payslip || !(isPayroll || isOwnPublished)) return jsonError("Payslip not found", 404);

    const pdf = await payslipPdf(payslip);
    const download = new URL(request.url).searchParams.get("download") === "1";
    const filename = `payslip_${payslip.month}_${payslip.employeeCode.replace(/[^\w-]/g, "")}.pdf`;

    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Payslip PDF error:", error);
    return jsonError("Failed to create payslip PDF", 500);
  }
}
