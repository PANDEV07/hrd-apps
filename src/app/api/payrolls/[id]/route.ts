import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";
import { notifyUsers } from "@/lib/notifications";
import { formatMonthLabelID, type PayrollStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const ALLOWED_STATUS: PayrollStatus[] = ["draft", "published", "paid"];

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "hrd") {
      return NextResponse.json(
        { error: "Only HR Admins can update payroll records." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const payrollId = Number(id);
    if (!Number.isInteger(payrollId) || payrollId <= 0) {
      return NextResponse.json({ error: "Invalid payroll ID." }, { status: 400 });
    }

    const body = await request.json();
    await ensureDatabaseInitialized();
    const sql = getSql();

    const rows = await sql`SELECT * FROM payrolls WHERE id = ${payrollId} LIMIT 1`;
    if (rows.length === 0) {
      return NextResponse.json(
        { error: "Payroll record not found." },
        { status: 404 }
      );
    }

    const current = rows[0] as {
      user_id: number;
      period_month: string;
      base_salary: number;
      allowance: number;
      overtime_pay: number;
      bonus: number;
      late_deduction: number;
      bpjs_deduction: number;
      other_deduction: number;
      status: PayrollStatus;
      note: string | null;
    };

    const baseSalary =
      body.base_salary !== undefined
        ? Math.max(0, Math.round(Number(body.base_salary) || 0))
        : current.base_salary;
    const allowance =
      body.allowance !== undefined
        ? Math.max(0, Math.round(Number(body.allowance) || 0))
        : current.allowance;
    const overtimePay =
      body.overtime_pay !== undefined
        ? Math.max(0, Math.round(Number(body.overtime_pay) || 0))
        : current.overtime_pay;
    const bonus =
      body.bonus !== undefined
        ? Math.max(0, Math.round(Number(body.bonus) || 0))
        : current.bonus;
    const lateDeduction =
      body.late_deduction !== undefined
        ? Math.max(0, Math.round(Number(body.late_deduction) || 0))
        : current.late_deduction;
    const bpjsDeduction =
      body.bpjs_deduction !== undefined
        ? Math.max(0, Math.round(Number(body.bpjs_deduction) || 0))
        : current.bpjs_deduction;
    const otherDeduction =
      body.other_deduction !== undefined
        ? Math.max(0, Math.round(Number(body.other_deduction) || 0))
        : current.other_deduction;
    const note =
      body.note !== undefined
        ? String(body.note || "").trim().slice(0, 500) || null
        : current.note;

    const requestedStatus = body.status as PayrollStatus | undefined;
    const nextStatus: PayrollStatus =
      requestedStatus && ALLOWED_STATUS.includes(requestedStatus)
        ? requestedStatus
        : current.status;

    const netSalary = Math.max(
      0,
      baseSalary +
        allowance +
        overtimePay +
        bonus -
        lateDeduction -
        bpjsDeduction -
        otherDeduction
    );

    const setPublishedNow =
      (nextStatus === "published" || nextStatus === "paid") &&
      current.status === "draft";

    const updated = await sql`
      UPDATE payrolls
      SET
        base_salary = ${baseSalary},
        allowance = ${allowance},
        overtime_pay = ${overtimePay},
        bonus = ${bonus},
        late_deduction = ${lateDeduction},
        bpjs_deduction = ${bpjsDeduction},
        other_deduction = ${otherDeduction},
        net_salary = ${netSalary},
        status = ${nextStatus},
        note = ${note},
        published_at = CASE WHEN ${setPublishedNow} THEN NOW() ELSE published_at END
      WHERE id = ${payrollId}
      RETURNING *
    `;

    if (
      (nextStatus === "published" || nextStatus === "paid") &&
      nextStatus !== current.status
    ) {
      const monthLabel = formatMonthLabelID(current.period_month);
      await notifyUsers([
        {
          userId: current.user_id,
          category: "payroll",
          title:
            nextStatus === "paid"
              ? `Salary Paid — ${monthLabel}`
              : `Payslip Published — ${monthLabel}`,
          message: `Your ${monthLabel} payslip is now ${nextStatus === "paid" ? "Paid" : "Published"} and available to download as PDF.`,
          targetTab: "payslip",
        },
      ]);
    }

    return NextResponse.json({
      message:
        nextStatus === "paid"
          ? "Payroll marked as Paid."
          : nextStatus === "published"
            ? "Payslip published successfully."
            : "Payroll details updated successfully.",
      payroll: updated[0],
    });
  } catch (err) {
    console.error("PATCH /api/payrolls/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update payroll." },
      { status: 500 }
    );
  }
}
