import { NextResponse } from "next/server";
import { getSessionAuth } from "@/lib/auth";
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
    const auth = await getSessionAuth();
    if (!auth) {
      return NextResponse.json({ user: null, databaseConfigured: true });
    }

    await ensureDatabaseInitialized();
    const sql = getSql();
    const today = getJakartaDateString();
    const currentMonth = today.slice(0, 7);

    // Single parallel batch (1 DB round-trip instead of 3 sequential waterfalls!)
    const [
      userRows,
      settingsRows,
      todayAttendanceRows,
      statsRows,
      announcementsRows,
      latestPayslipRows,
      hrdRows,
    ] = await Promise.all([
      sql`
        SELECT
          u.id, u.employee_code, u.name, u.email, u.role, u.department, u.position,
          u.manager_id, m.name AS manager_name,
          u.annual_leave_quota, u.annual_leave_used, u.base_salary, u.allowance,
          u.overtime_rate_per_hour, u.late_penalty_per_day, u.is_active, u.created_at
        FROM users u
        LEFT JOIN users m ON m.id = u.manager_id
        WHERE u.id = ${auth.id} AND u.is_active = TRUE
        LIMIT 1
      `,
      sql`SELECT * FROM company_settings WHERE id = 1 LIMIT 1`,
      sql`
        SELECT
          id, user_id, TO_CHAR(work_date, 'YYYY-MM-DD') AS work_date,
          clock_in_at, clock_in_lat, clock_in_lng, clock_in_address, clock_in_distance_m,
          (clock_in_photo IS NOT NULL) AS has_clock_in_photo,
          clock_in_status, clock_in_note,
          clock_out_at, clock_out_lat, clock_out_lng, clock_out_address, clock_out_distance_m,
          (clock_out_photo IS NOT NULL) AS has_clock_out_photo,
          clock_out_status, clock_out_note,
          work_mode, approval_status, manager_approval_status,
          manager_approved_by, manager_approved_at, manager_approval_note,
          approved_by, approved_at, approval_note, created_at
        FROM attendances
        WHERE user_id = ${auth.id} AND work_date = ${today}::date
        LIMIT 1
      `,
      sql`
        SELECT
          (SELECT COUNT(*)::int FROM hr_requests
           WHERE user_id = ${auth.id} AND status IN ('pending', 'pending_manager', 'pending_hr')) AS my_pending_requests,
          (SELECT COUNT(*)::int FROM attendances
           WHERE user_id = ${auth.id} AND TO_CHAR(work_date, 'YYYY-MM') = ${currentMonth}) AS month_total_days,
          (SELECT COUNT(*)::int FROM attendances
           WHERE user_id = ${auth.id} AND TO_CHAR(work_date, 'YYYY-MM') = ${currentMonth} AND clock_in_status = 'on_time') AS month_on_time_days,
          (SELECT COUNT(*)::int FROM attendances
           WHERE user_id = ${auth.id} AND TO_CHAR(work_date, 'YYYY-MM') = ${currentMonth} AND clock_in_status = 'late') AS month_late_days,
          (SELECT COUNT(*)::int FROM users u LEFT JOIN users mgr ON mgr.id = u.manager_id
           WHERE (u.manager_id = ${auth.id} OR mgr.manager_id = ${auth.id}) AND u.is_active = TRUE) AS team_direct_reports,
          (SELECT COUNT(*)::int FROM hr_requests r JOIN users u ON u.id = r.user_id LEFT JOIN users mgr ON mgr.id = u.manager_id
           WHERE (u.manager_id = ${auth.id} OR mgr.manager_id = ${auth.id}) AND r.status IN ('pending', 'pending_manager')) AS team_pending_requests,
          (SELECT COUNT(*)::int FROM attendances a JOIN users u ON u.id = a.user_id LEFT JOIN users mgr ON mgr.id = u.manager_id
           WHERE (u.manager_id = ${auth.id} OR mgr.manager_id = ${auth.id}) AND a.approval_status IN ('pending', 'pending_manager')) AS team_pending_attendances,
          (SELECT COUNT(*)::int FROM notifications
           WHERE user_id = ${auth.id} AND is_read = FALSE) AS unread_notifications
      `,
      sql`
        SELECT a.*, COALESCE(a.priority, 'normal') AS priority, u.name AS author_name
        FROM announcements a
        LEFT JOIN users u ON u.id = a.created_by
        ORDER BY
          a.is_pinned DESC,
          CASE COALESCE(a.priority, 'normal')
            WHEN 'critical' THEN 0
            WHEN 'warning' THEN 1
            ELSE 2
          END ASC,
          a.created_at DESC
        LIMIT 8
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
        WHERE p.user_id = ${auth.id}
          AND p.status IN ('published', 'paid')
        ORDER BY p.period_month DESC
        LIMIT 1
      `,
      auth.role === "hrd"
        ? sql`
            SELECT
              (SELECT COUNT(*)::int FROM hr_requests WHERE status = 'pending_hr') AS pending_requests,
              (SELECT COUNT(*)::int FROM attendances WHERE approval_status = 'pending_hr') AS pending_attendances,
              (SELECT COUNT(*)::int FROM hr_consultations WHERE status IN ('open', 'in_review')) AS open_consultations,
              (SELECT COUNT(*)::int FROM attendances WHERE work_date = ${today}::date AND clock_in_at IS NOT NULL) AS present_today,
              (SELECT COUNT(*)::int FROM users WHERE is_active = TRUE) AS total_employees
          `
        : Promise.resolve([]),
    ]);

    const user = userRows[0];
    if (!user) {
      return NextResponse.json({ user: null, databaseConfigured: true });
    }

    const s = (statsRows[0] || {}) as {
      my_pending_requests?: number;
      month_total_days?: number;
      month_on_time_days?: number;
      month_late_days?: number;
      team_direct_reports?: number;
      team_pending_requests?: number;
      team_pending_attendances?: number;
      unread_notifications?: number;
    };

    const h = (hrdRows[0] || null) as {
      pending_requests?: number;
      pending_attendances?: number;
      open_consultations?: number;
      present_today?: number;
      total_employees?: number;
    } | null;

    const hrdSummary =
      user.role === "hrd" && h
        ? {
            pendingRequests: h.pending_requests ?? 0,
            pendingAttendances: h.pending_attendances ?? 0,
            openConsultations: h.open_consultations ?? 0,
            presentToday: h.present_today ?? 0,
            totalEmployees: h.total_employees ?? 0,
          }
        : null;

    return NextResponse.json({
      databaseConfigured: true,
      user,
      settings: settingsRows[0] ?? null,
      todayAttendance: todayAttendanceRows[0] ?? null,
      announcements: announcementsRows,
      latestPayslip: latestPayslipRows[0] ?? null,
      summary: {
        myPendingRequests: s.my_pending_requests ?? 0,
        unreadNotifications: s.unread_notifications ?? 0,
        monthAttendance: {
          total_days: s.month_total_days ?? 0,
          on_time_days: s.month_on_time_days ?? 0,
          late_days: s.month_late_days ?? 0,
        },
        team: {
          directReportsCount: s.team_direct_reports ?? 0,
          pendingRequests: s.team_pending_requests ?? 0,
          pendingAttendances: s.team_pending_attendances ?? 0,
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
