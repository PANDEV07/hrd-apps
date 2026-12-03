import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql, isDatabaseConfigured } from "@/lib/db";
import { getJakartaDateString } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { user: null, databaseConfigured: false },
      { status: 200 }
    );
  }

  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ user: null, databaseConfigured: true });
    }

    await ensureDatabaseInitialized();
    const sql = getSql();
    const today = getJakartaDateString();

    const [
      settingsRows,
      todayAttendanceRows,
      myPendingRows,
      monthStatsRows,
      announcementsRows,
      latestPayslipRows,
      directReportsRows,
      teamPendingReqRows,
      teamPendingAttRows,
    ] = await Promise.all([
      sql`SELECT * FROM company_settings WHERE id = 1 LIMIT 1`,
      sql`
        SELECT * FROM attendances
        WHERE user_id = ${user.id} AND work_date = ${today}::date
        LIMIT 1
      `,
      sql`
        SELECT COUNT(*)::int AS total FROM hr_requests
        WHERE user_id = ${user.id} AND status IN ('pending', 'pending_manager', 'pending_hr')
      `,
      sql`
        SELECT
          COUNT(*)::int AS total_days,
          COUNT(*) FILTER (WHERE clock_in_status = 'on_time')::int AS on_time_days,
          COUNT(*) FILTER (WHERE clock_in_status = 'late')::int AS late_days
        FROM attendances
        WHERE user_id = ${user.id}
          AND TO_CHAR(work_date, 'YYYY-MM') = ${today.slice(0, 7)}
      `,
      sql`
        SELECT a.*, u.name AS author_name
        FROM announcements a
        LEFT JOIN users u ON u.id = a.created_by
        ORDER BY a.is_pinned DESC, a.created_at DESC
        LIMIT 6
      `,
      sql`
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
        LIMIT 1
      `,
      sql`
        SELECT COUNT(*)::int AS total
        FROM users u
        LEFT JOIN users mgr ON mgr.id = u.manager_id
        WHERE (u.manager_id = ${user.id} OR mgr.manager_id = ${user.id}) AND u.is_active = TRUE
      `,
      sql`
        SELECT COUNT(*)::int AS total
        FROM hr_requests r
        JOIN users u ON u.id = r.user_id
        LEFT JOIN users mgr ON mgr.id = u.manager_id
        WHERE (u.manager_id = ${user.id} OR mgr.manager_id = ${user.id}) AND r.status IN ('pending', 'pending_manager')
      `,
      sql`
        SELECT COUNT(*)::int AS total
        FROM attendances a
        JOIN users u ON u.id = a.user_id
        LEFT JOIN users mgr ON mgr.id = u.manager_id
        WHERE (u.manager_id = ${user.id} OR mgr.manager_id = ${user.id}) AND a.approval_status IN ('pending', 'pending_manager')
      `,
    ]);

    let hrdSummary = null;
    if (user.role === "hrd") {
      const [pendingAllRows, pendingAttRows, presentTodayRows, totalEmpRows] =
        await Promise.all([
          sql`SELECT COUNT(*)::int AS total FROM hr_requests WHERE status = 'pending_hr'`,
          sql`SELECT COUNT(*)::int AS total FROM attendances WHERE approval_status = 'pending_hr'`,
          sql`SELECT COUNT(*)::int AS total FROM attendances WHERE work_date = ${today}::date AND clock_in_at IS NOT NULL`,
          sql`SELECT COUNT(*)::int AS total FROM users WHERE is_active = TRUE`,
        ]);
      hrdSummary = {
        pendingRequests: (pendingAllRows[0] as { total: number })?.total ?? 0,
        pendingAttendances:
          (pendingAttRows[0] as { total: number })?.total ?? 0,
        presentToday: (presentTodayRows[0] as { total: number })?.total ?? 0,
        totalEmployees: (totalEmpRows[0] as { total: number })?.total ?? 0,
      };
    }

    return NextResponse.json({
      databaseConfigured: true,
      user,
      settings: settingsRows[0] ?? null,
      todayAttendance: todayAttendanceRows[0] ?? null,
      announcements: announcementsRows,
      latestPayslip: latestPayslipRows[0] ?? null,
      summary: {
        myPendingRequests: (myPendingRows[0] as { total: number })?.total ?? 0,
        monthAttendance: monthStatsRows[0] ?? {
          total_days: 0,
          on_time_days: 0,
          late_days: 0,
        },
        team: {
          directReportsCount:
            (directReportsRows[0] as { total: number })?.total ?? 0,
          pendingRequests:
            (teamPendingReqRows[0] as { total: number })?.total ?? 0,
          pendingAttendances:
            (teamPendingAttRows[0] as { total: number })?.total ?? 0,
        },
        hrd: hrdSummary,
      },
    });
  } catch (err) {
    console.error("Auth me error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Database error" },
      { status: 500 }
    );
  }
}
