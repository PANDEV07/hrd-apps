import { NextResponse } from "next/server";
import { getCurrentUser, getSessionAuth } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";
import {
  calculateDistanceMeters,
  getJakartaDateString,
  getJakartaTimeHHMM,
  timeToMinutes,
} from "@/lib/time";
import {
  notifyAllHrd,
  notifySupervisors,
  notifyUsers,
} from "@/lib/notifications";
import type { CompanySettings, WorkMode } from "@/lib/types";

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
    const dateFilter = searchParams.get("date");

    const isAll = scope === "all" && user.role === "hrd";
    const isTeam = scope === "team";

    let records;
    if (isAll) {
      if (dateFilter) {
        records = await sql`
          SELECT
            a.id, a.user_id, TO_CHAR(a.work_date, 'YYYY-MM-DD') AS work_date,
            a.clock_in_at, a.clock_in_lat, a.clock_in_lng, a.clock_in_address, a.clock_in_distance_m,
            NULL::text AS clock_in_photo, (a.clock_in_photo IS NOT NULL) AS has_clock_in_photo,
            a.clock_in_status, a.clock_in_note,
            a.clock_out_at, a.clock_out_lat, a.clock_out_lng, a.clock_out_address, a.clock_out_distance_m,
            NULL::text AS clock_out_photo, (a.clock_out_photo IS NOT NULL) AS has_clock_out_photo,
            a.clock_out_status, a.clock_out_note,
            a.work_mode, a.approval_status, a.manager_approval_status,
            a.manager_approved_by, a.manager_approved_at, a.manager_approval_note,
            a.approved_by, a.approved_at, a.approval_note, a.created_at,
            u.name AS employee_name,
            u.employee_code,
            u.department,
            u.position,
            u.manager_id,
            mgr.name AS manager_name,
            map.name AS manager_approver_name,
            ap.name AS approver_name
          FROM attendances a
          JOIN users u ON u.id = a.user_id
          LEFT JOIN users mgr ON mgr.id = u.manager_id
          LEFT JOIN users map ON map.id = a.manager_approved_by
          LEFT JOIN users ap ON ap.id = a.approved_by
          WHERE a.work_date = ${dateFilter}::date
          ORDER BY a.clock_in_at DESC NULLS LAST, u.name ASC
        `;
      } else {
        records = await sql`
          SELECT
            a.id, a.user_id, TO_CHAR(a.work_date, 'YYYY-MM-DD') AS work_date,
            a.clock_in_at, a.clock_in_lat, a.clock_in_lng, a.clock_in_address, a.clock_in_distance_m,
            NULL::text AS clock_in_photo, (a.clock_in_photo IS NOT NULL) AS has_clock_in_photo,
            a.clock_in_status, a.clock_in_note,
            a.clock_out_at, a.clock_out_lat, a.clock_out_lng, a.clock_out_address, a.clock_out_distance_m,
            NULL::text AS clock_out_photo, (a.clock_out_photo IS NOT NULL) AS has_clock_out_photo,
            a.clock_out_status, a.clock_out_note,
            a.work_mode, a.approval_status, a.manager_approval_status,
            a.manager_approved_by, a.manager_approved_at, a.manager_approval_note,
            a.approved_by, a.approved_at, a.approval_note, a.created_at,
            u.name AS employee_name,
            u.employee_code,
            u.department,
            u.position,
            u.manager_id,
            mgr.name AS manager_name,
            map.name AS manager_approver_name,
            ap.name AS approver_name
          FROM attendances a
          JOIN users u ON u.id = a.user_id
          LEFT JOIN users mgr ON mgr.id = u.manager_id
          LEFT JOIN users map ON map.id = a.manager_approved_by
          LEFT JOIN users ap ON ap.id = a.approved_by
          WHERE TO_CHAR(a.work_date, 'YYYY-MM') = ${month}
          ORDER BY
            CASE
              WHEN a.approval_status = 'pending_hr' THEN 0
              WHEN a.approval_status IN ('pending_manager', 'pending') THEN 1
              ELSE 2
            END,
            a.work_date DESC,
            a.clock_in_at DESC NULLS LAST
          LIMIT 250
        `;
      }
    } else if (isTeam) {
      records = await sql`
        SELECT
          a.id, a.user_id, TO_CHAR(a.work_date, 'YYYY-MM-DD') AS work_date,
          a.clock_in_at, a.clock_in_lat, a.clock_in_lng, a.clock_in_address, a.clock_in_distance_m,
          NULL::text AS clock_in_photo, (a.clock_in_photo IS NOT NULL) AS has_clock_in_photo,
          a.clock_in_status, a.clock_in_note,
          a.clock_out_at, a.clock_out_lat, a.clock_out_lng, a.clock_out_address, a.clock_out_distance_m,
          NULL::text AS clock_out_photo, (a.clock_out_photo IS NOT NULL) AS has_clock_out_photo,
          a.clock_out_status, a.clock_out_note,
          a.work_mode, a.approval_status, a.manager_approval_status,
          a.manager_approved_by, a.manager_approved_at, a.manager_approval_note,
          a.approved_by, a.approved_at, a.approval_note, a.created_at,
          u.name AS employee_name,
          u.employee_code,
          u.department,
          u.position,
          u.manager_id,
          mgr.name AS manager_name,
          map.name AS manager_approver_name,
          ap.name AS approver_name
        FROM attendances a
        JOIN users u ON u.id = a.user_id
        LEFT JOIN users mgr ON mgr.id = u.manager_id
        LEFT JOIN users map ON map.id = a.manager_approved_by
        LEFT JOIN users ap ON ap.id = a.approved_by
        WHERE (u.manager_id = ${user.id} OR mgr.manager_id = ${user.id})
          AND TO_CHAR(a.work_date, 'YYYY-MM') = ${month}
        ORDER BY
          CASE
            WHEN a.approval_status IN ('pending_manager', 'pending') THEN 0
            WHEN a.approval_status = 'pending_hr' THEN 1
            ELSE 2
          END,
          a.work_date DESC,
          a.clock_in_at DESC NULLS LAST
        LIMIT 200
      `;
    } else {
      records = await sql`
        SELECT
          a.id, a.user_id, TO_CHAR(a.work_date, 'YYYY-MM-DD') AS work_date,
          a.clock_in_at, a.clock_in_lat, a.clock_in_lng, a.clock_in_address, a.clock_in_distance_m,
          NULL::text AS clock_in_photo, (a.clock_in_photo IS NOT NULL) AS has_clock_in_photo,
          a.clock_in_status, a.clock_in_note,
          a.clock_out_at, a.clock_out_lat, a.clock_out_lng, a.clock_out_address, a.clock_out_distance_m,
          NULL::text AS clock_out_photo, (a.clock_out_photo IS NOT NULL) AS has_clock_out_photo,
          a.clock_out_status, a.clock_out_note,
          a.work_mode, a.approval_status, a.manager_approval_status,
          a.manager_approved_by, a.manager_approved_at, a.manager_approval_note,
          a.approved_by, a.approved_at, a.approval_note, a.created_at,
          u.name AS employee_name,
          u.employee_code,
          u.department,
          u.position,
          u.manager_id,
          mgr.name AS manager_name,
          map.name AS manager_approver_name,
          ap.name AS approver_name
        FROM attendances a
        JOIN users u ON u.id = a.user_id
        LEFT JOIN users mgr ON mgr.id = u.manager_id
        LEFT JOIN users map ON map.id = a.manager_approved_by
        LEFT JOIN users ap ON ap.id = a.approved_by
        WHERE a.user_id = ${user.id}
          AND TO_CHAR(a.work_date, 'YYYY-MM') = ${month}
        ORDER BY a.work_date DESC
      `;
    }

    return NextResponse.json({ records, month });
  } catch (err) {
    console.error("GET /api/attendance error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load attendance data." },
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

    const body = await request.json();
    const action = body.action as "clock_in" | "clock_out";
    if (action !== "clock_in" && action !== "clock_out") {
      return NextResponse.json(
        { error: "Invalid attendance action." },
        { status: 400 }
      );
    }

    const lat = typeof body.lat === "number" ? body.lat : null;
    const lng = typeof body.lng === "number" ? body.lng : null;
    const address =
      typeof body.address === "string" && body.address.trim()
        ? body.address.trim().slice(0, 300)
        : lat !== null && lng !== null
          ? `${lat.toFixed(6)}, ${lng.toFixed(6)}`
          : "Location unavailable";
    const photo = typeof body.photo === "string" ? body.photo : null;
    const note =
      typeof body.note === "string" ? body.note.trim().slice(0, 500) : null;
    const rawWorkMode = String(body.work_mode || "WFO").toUpperCase();
    const workMode: WorkMode =
      rawWorkMode === "WFH"
        ? "WFH"
        : rawWorkMode === "DINAS"
          ? "Dinas"
          : "WFO";

    if (!photo || !photo.startsWith("data:image/")) {
      return NextResponse.json(
        { error: "A selfie photo is required before clocking in or out." },
        { status: 400 }
      );
    }

    if (photo.length > 600_000) {
      return NextResponse.json(
        { error: "Photo size is too large. Please retake the photo." },
        { status: 400 }
      );
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    const settingsRows = await sql`SELECT * FROM company_settings WHERE id = 1 LIMIT 1`;
    const settings = settingsRows[0] as unknown as CompanySettings | undefined;

    const today = getJakartaDateString();
    const nowHHMM = getJakartaTimeHHMM();
    const nowMinutes = timeToMinutes(nowHHMM);

    const distanceMeters =
      lat !== null && lng !== null && settings
        ? calculateDistanceMeters(
            lat,
            lng,
            Number(settings.office_lat),
            Number(settings.office_lng)
          )
        : null;

    const existingRows = await sql`
      SELECT * FROM attendances
      WHERE user_id = ${user.id} AND work_date = ${today}::date
      LIMIT 1
    `;
    const existing = existingRows[0] as
      | { id: number; clock_in_at: string | null; clock_out_at: string | null }
      | undefined;

    if (action === "clock_in") {
      if (existing?.clock_in_at) {
        return NextResponse.json(
          { error: "You have already clocked in today." },
          { status: 409 }
        );
      }

      // Determine 2-stage attendance approval: Manager (Step 1) -> HR (Step 2)
      let needsManagerStep = false;
      if (user.manager_id) {
        const mgrRows = await sql`
          SELECT id, role, is_active FROM users WHERE id = ${user.manager_id} LIMIT 1
        `;
        const mgr = mgrRows[0] as
          | { id: number; role: string; is_active: boolean }
          | undefined;
        if (mgr && mgr.is_active && mgr.role !== "hrd") {
          needsManagerStep = true;
        }
      }

      const initialApproval = needsManagerStep ? "pending_manager" : "pending_hr";
      const initialMgrApproval = needsManagerStep ? "pending" : "skipped";

      const startMinutes = timeToMinutes(settings?.work_start_time || "08:00");
      const tolerance = Number(settings?.late_tolerance_minutes ?? 15);
      const status = nowMinutes > startMinutes + tolerance ? "late" : "on_time";

      const inserted = await sql`
        INSERT INTO attendances (
          user_id, work_date, clock_in_at, clock_in_lat, clock_in_lng,
          clock_in_address, clock_in_distance_m, clock_in_photo,
          clock_in_status, clock_in_note, work_mode,
          approval_status, manager_approval_status
        )
        VALUES (
          ${user.id}, ${today}::date, NOW(), ${lat}, ${lng},
          ${address}, ${distanceMeters}, ${photo},
          ${status}, ${note}, ${workMode},
          ${initialApproval}, ${initialMgrApproval}
        )
        RETURNING *, TO_CHAR(work_date, 'YYYY-MM-DD') AS work_date
      `;

      await Promise.all([
        notifyUsers([
          {
            userId: user.id,
            category: "attendance",
            title: `Clock-In Recorded (${status === "late" ? "Late" : "On Time"})`,
            message: needsManagerStep
              ? `Clock-in on ${today} (${workMode}) submitted for Step 1 manager verification.`
              : `Clock-in on ${today} (${workMode}) submitted for HR verification.`,
            targetTab: "attendance",
          },
        ]),
        needsManagerStep
          ? notifySupervisors(user.id, {
              category: "attendance",
              title: `Attendance Verification: ${user.name}`,
              message: `${user.name} clocked in on ${today} (${workMode}, ${status === "late" ? "Late" : "On Time"}). Awaiting Step 1 verification.`,
              targetTab: "org",
              targetSubTab: "attendance",
            })
          : notifyAllHrd(
              {
                category: "attendance",
                title: `HR Attendance Verification: ${user.name}`,
                message: `${user.name} clocked in on ${today} (${workMode}). Ready for HR verification.`,
                targetTab: "hrd",
                targetSubTab: "attendance",
              },
              user.id
            ),
      ]);

      return NextResponse.json({
        message:
          status === "late"
            ? "Clock-in recorded (Late)."
            : "Clock-in recorded successfully (On Time).",
        record: inserted[0],
      });
    } else {
      if (!existing?.clock_in_at) {
        return NextResponse.json(
          { error: "You have not clocked in yet today." },
          { status: 400 }
        );
      }
      if (existing.clock_out_at) {
        return NextResponse.json(
          { error: "You have already clocked out today." },
          { status: 409 }
        );
      }

      const endMinutes = timeToMinutes(settings?.work_end_time || "17:00");
      const outStatus =
        nowMinutes < endMinutes - 5
          ? "early_leave"
          : nowMinutes > endMinutes + 60
            ? "overtime"
            : "normal";

      const updated = await sql`
        UPDATE attendances
        SET
          clock_out_at = NOW(),
          clock_out_lat = ${lat},
          clock_out_lng = ${lng},
          clock_out_address = ${address},
          clock_out_distance_m = ${distanceMeters},
          clock_out_photo = ${photo},
          clock_out_status = ${outStatus},
          clock_out_note = ${note}
        WHERE id = ${existing.id}
        RETURNING *, TO_CHAR(work_date, 'YYYY-MM-DD') AS work_date
      `;

      return NextResponse.json({
        message: "Clock-out recorded successfully. Thank you for your work today!",
        record: updated[0],
      });
    }
  } catch (err) {
    console.error("POST /api/attendance error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save attendance." },
      { status: 500 }
    );
  }
}
