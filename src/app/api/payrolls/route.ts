import { NextResponse } from "next/server";
import { getCurrentUser, getSessionAuth } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";
import { getJakartaDateString } from "@/lib/time";
import { notifyUsers } from "@/lib/notifications";
import { formatMonthLabelID } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await getSessionAuth();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const sql = getSql();
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope") || "mine";
    const month = searchParams.get("month") || getJakartaDateString().slice(0, 7);

    const isAll = scope === "all" && user.role === "hrd";

    const payrolls = isAll
      ? await sql`
          SELECT
            p.*,
            u.name AS employee_name,
            u.employee_code,
            u.department,
            u.position
          FROM payrolls p
          JOIN users u ON u.id = p.user_id
          WHERE p.period_month = ${month}
          ORDER BY u.name ASC
        `
      : await sql`
          SELECT
            p.*,
            u.name AS employee_name,
            u.employee_code,
            u.department,
            u.position
          FROM payrolls p
          JOIN users u ON u.id = p.user_id
          WHERE p.user_id = ${user.id}
            AND p.status IN ('published', 'paid')
          ORDER BY p.period_month DESC
          LIMIT 24
        `;

    return NextResponse.json({ payrolls, month });
  } catch (err) {
    console.error("GET /api/payrolls error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load payroll data." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "hrd") {
      return NextResponse.json(
        { error: "Only HR Admins can generate payroll." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const periodMonth = String(
      body.period_month || getJakartaDateString().slice(0, 7)
    ).trim();

    if (!/^\d{4}-\d{2}$/.test(periodMonth)) {
      return NextResponse.json(
        { error: "Invalid period month format (YYYY-MM)." },
        { status: 400 }
      );
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    if (body.action === "publish_all") {
      const published = await sql`
        UPDATE payrolls
        SET status = 'published', published_at = NOW()
        WHERE period_month = ${periodMonth} AND status = 'draft'
        RETURNING id, user_id
      `;
      const monthLabel = formatMonthLabelID(periodMonth);
      await notifyUsers(
        published.map((p) => ({
          userId: p.user_id as number,
          category: "payroll" as const,
          title: `Payslip Published — ${monthLabel}`,
          message: `Your ${monthLabel} payslip is now published and ready to view or download as PDF.`,
          targetTab: "payslip",
        }))
      );
      return NextResponse.json({
        message: `${published.length} payslip(s) published to employees.`,
      });
    }

    const activeUsers = await sql`
      SELECT
        id, base_salary, allowance, overtime_rate_per_hour, late_penalty_per_day
      FROM users
      WHERE is_active = TRUE
    `;

    let generatedCount = 0;

    for (const emp of activeUsers) {
      const empId = emp.id as number;
      const baseSalary = Number(emp.base_salary || 0);
      const allowance = Number(emp.allowance || 0);
      const overtimeRate = Number(emp.overtime_rate_per_hour || 35000);
      const latePenalty = Number(emp.late_penalty_per_day || 25000);

      const [attRows, otRows, existingRows] = await Promise.all([
        sql`
          SELECT
            COUNT(*) FILTER (WHERE clock_in_at IS NOT NULL)::int AS present_days,
            COUNT(*) FILTER (WHERE clock_in_status = 'late')::int AS late_count
          FROM attendances
          WHERE user_id = ${empId}
            AND TO_CHAR(work_date, 'YYYY-MM') = ${periodMonth}
        `,
        sql`
          SELECT COALESCE(SUM(duration_hours), 0)::double precision AS total_ot_hours
          FROM hr_requests
          WHERE user_id = ${empId}
            AND request_type = 'lembur'
            AND status = 'approved'
            AND TO_CHAR(start_date, 'YYYY-MM') = ${periodMonth}
        `,
        sql`
          SELECT id, status, bonus, other_deduction, note
          FROM payrolls
          WHERE user_id = ${empId} AND period_month = ${periodMonth}
          LIMIT 1
        `,
      ]);

      const existing = existingRows[0] as
        | {
            id: number;
            status: string;
            bonus: number;
            other_deduction: number;
            note: string | null;
          }
        | undefined;
      if (existing?.status === "paid") {
        continue;
      }

      const presentDays = Number(attRows[0]?.present_days || 0);
      const lateCount = Number(attRows[0]?.late_count || 0);
      const overtimeHours =
        Math.round(Number(otRows[0]?.total_ot_hours || 0) * 100) / 100;
      const overtimePay = Math.round(overtimeHours * overtimeRate);
      const lateDeduction = lateCount * latePenalty;
      const bpjsDeduction = Math.round(baseSalary * 0.03);
      const bonus = Number(existing?.bonus || 0);
      const otherDeduction = Number(existing?.other_deduction || 0);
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

      await sql`
        INSERT INTO payrolls (
          user_id, period_month, base_salary, allowance, overtime_hours, overtime_pay,
          bonus, late_count, late_deduction, bpjs_deduction, other_deduction,
          net_salary, present_days, status, generated_by
        )
        VALUES (
          ${empId}, ${periodMonth}, ${baseSalary}, ${allowance}, ${overtimeHours}, ${overtimePay},
          ${bonus}, ${lateCount}, ${lateDeduction}, ${bpjsDeduction}, ${otherDeduction},
          ${netSalary}, ${presentDays}, 'draft', ${user.id}
        )
        ON CONFLICT (user_id, period_month) DO UPDATE SET
          base_salary = EXCLUDED.base_salary,
          allowance = EXCLUDED.allowance,
          overtime_hours = EXCLUDED.overtime_hours,
          overtime_pay = EXCLUDED.overtime_pay,
          late_count = EXCLUDED.late_count,
          late_deduction = EXCLUDED.late_deduction,
          bpjs_deduction = EXCLUDED.bpjs_deduction,
          net_salary = EXCLUDED.net_salary,
          present_days = EXCLUDED.present_days,
          generated_by = EXCLUDED.generated_by
      `;
      generatedCount++;
    }

    return NextResponse.json({
      message: `Payroll for ${periodMonth} generated for ${generatedCount} active employee(s).`,
    });
  } catch (err) {
    console.error("POST /api/payrolls error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate payroll." },
      { status: 500 }
    );
  }
}
