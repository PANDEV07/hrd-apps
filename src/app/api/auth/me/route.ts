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
    ] = await Promise.all([
      sql`SELECT * FROM company_settings WHERE id = 1 LIMIT 1`,
      sql`
        SELECT * FROM attendances
        WHERE user_id = ${user.id} AND work_date = ${today}::date
        LIMIT 1
      `,
      sql`
        SELECT COUNT(*)::int AS total FROM hr_requests
        WHERE user_id = ${user.id} AND status = 'pending'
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
    ]);

    let hrdSummary = null;
    if (user.role === "hrd") {
      const [pendingAllRows, presentTodayRows, totalEmpRows] = await Promise.all([
        sql`SELECT COUNT(*)::int AS total FROM hr_requests WHERE status = 'pending'`,
        sql`SELECT COUNT(*)::int AS total FROM attendances WHERE work_date = ${today}::date AND clock_in_at IS NOT NULL`,
        sql`SELECT COUNT(*)::int AS total FROM users WHERE is_active = TRUE`,
      ]);
      hrdSummary = {
        pendingRequests: (pendingAllRows[0] as { total: number })?.total ?? 0,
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
      summary: {
        myPendingRequests: (myPendingRows[0] as { total: number })?.total ?? 0,
        monthAttendance: monthStatsRows[0] ?? {
          total_days: 0,
          on_time_days: 0,
          late_days: 0,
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
