import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";
import { timeToMinutes } from "@/lib/time";
import type { CompanySettings } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const requestId = Number(id);
    if (!Number.isInteger(requestId) || requestId <= 0) {
      return NextResponse.json({ error: "Invalid request ID." }, { status: 400 });
    }

    const body = await request.json();
    const action = body.action as "approve" | "reject" | "cancel";
    const reviewNote =
      typeof body.review_note === "string"
        ? body.review_note.trim().slice(0, 500)
        : null;

    await ensureDatabaseInitialized();
    const sql = getSql();

    const rows = await sql`
      SELECT
        r.*,
        TO_CHAR(r.start_date, 'YYYY-MM-DD') AS start_date_str,
        u.manager_id AS requester_manager_id
      FROM hr_requests r
      JOIN users u ON u.id = r.user_id
      WHERE r.id = ${requestId}
      LIMIT 1
    `;
    if (rows.length === 0) {
      return NextResponse.json(
        { error: "Request not found." },
        { status: 404 }
      );
    }

    const existing = rows[0] as {
      id: number;
      user_id: number;
      requester_manager_id: number | null;
      request_type: string;
      sub_category: string | null;
      start_date_str: string;
      total_days: number;
      requested_time: string | null;
      end_time: string | null;
      reason: string;
      status: string;
    };

    if (existing.status !== "pending") {
      return NextResponse.json(
        { error: "This request has already been processed." },
        { status: 409 }
      );
    }

    if (action === "cancel") {
      if (existing.user_id !== user.id && user.role !== "hrd") {
        return NextResponse.json(
          { error: "You do not have permission to cancel this request." },
          { status: 403 }
        );
      }

      const updated = await sql`
        UPDATE hr_requests
        SET status = 'cancelled', reviewed_at = NOW(), review_note = 'Cancelled by requester'
        WHERE id = ${requestId}
        RETURNING *, TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date, TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date
      `;
      return NextResponse.json({
        message: "Request cancelled successfully.",
        request: updated[0],
      });
    }

    if (action === "approve" || action === "reject") {
      const isDirectManager = existing.requester_manager_id === user.id;
      const isHrd = user.role === "hrd";
      if (!isDirectManager && !isHrd) {
        return NextResponse.json(
          {
            error:
              "Only the requester's direct manager or HR Admin can approve or reject this request.",
          },
          { status: 403 }
        );
      }

      const nextStatus = action === "approve" ? "approved" : "rejected";

      const updated = await sql`
        UPDATE hr_requests
        SET
          status = ${nextStatus},
          reviewed_by = ${user.id},
          reviewed_at = NOW(),
          review_note = ${reviewNote}
        WHERE id = ${requestId}
        RETURNING *, TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date, TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date
      `;

      const isAnnualLeave =
        existing.sub_category === "Annual Leave" ||
        existing.sub_category === "Cuti Tahunan" ||
        !existing.sub_category;

      if (action === "approve" && existing.request_type === "cuti" && isAnnualLeave) {
        await sql`
          UPDATE users
          SET annual_leave_used = annual_leave_used + ${existing.total_days}
          WHERE id = ${existing.user_id}
        `;
      }

      if (action === "approve" && existing.request_type === "koreksi_absensi") {
        const settingsRows = await sql`SELECT * FROM company_settings WHERE id = 1 LIMIT 1`;
        const settings = settingsRows[0] as unknown as CompanySettings | undefined;
        const startMinutes = timeToMinutes(settings?.work_start_time || "08:00");
        const tolerance = Number(settings?.late_tolerance_minutes ?? 15);
        const endMinutes = timeToMinutes(settings?.work_end_time || "17:00");

        const clockInIso = existing.requested_time
          ? `${existing.start_date_str}T${existing.requested_time}:00+07:00`
          : null;
        const clockInStatus = existing.requested_time
          ? timeToMinutes(existing.requested_time) > startMinutes + tolerance
            ? "late"
            : "on_time"
          : null;

        const clockOutIso = existing.end_time
          ? `${existing.start_date_str}T${existing.end_time}:00+07:00`
          : null;
        const clockOutStatus = existing.end_time
          ? timeToMinutes(existing.end_time) < endMinutes - 5
            ? "early_leave"
            : timeToMinutes(existing.end_time) > endMinutes + 60
              ? "overtime"
              : "normal"
          : null;

        const correctionLabel = `HR Correction (${existing.sub_category || "Attendance Correction"})`;

        await sql`
          INSERT INTO attendances (
            user_id, work_date, clock_in_at, clock_in_address, clock_in_status, clock_in_note,
            clock_out_at, clock_out_address, clock_out_status, clock_out_note, work_mode
          )
          VALUES (
            ${existing.user_id}, ${existing.start_date_str}::date,
            ${clockInIso}::timestamptz, ${clockInIso ? correctionLabel : null}, ${clockInStatus}, ${clockInIso ? existing.reason : null},
            ${clockOutIso}::timestamptz, ${clockOutIso ? correctionLabel : null}, ${clockOutStatus}, ${clockOutIso ? existing.reason : null},
            'WFO'
          )
          ON CONFLICT (user_id, work_date) DO UPDATE SET
            clock_in_at = COALESCE(EXCLUDED.clock_in_at, attendances.clock_in_at),
            clock_in_address = COALESCE(EXCLUDED.clock_in_address, attendances.clock_in_address),
            clock_in_status = COALESCE(EXCLUDED.clock_in_status, attendances.clock_in_status),
            clock_in_note = COALESCE(EXCLUDED.clock_in_note, attendances.clock_in_note),
            clock_out_at = COALESCE(EXCLUDED.clock_out_at, attendances.clock_out_at),
            clock_out_address = COALESCE(EXCLUDED.clock_out_address, attendances.clock_out_address),
            clock_out_status = COALESCE(EXCLUDED.clock_out_status, attendances.clock_out_status),
            clock_out_note = COALESCE(EXCLUDED.clock_out_note, attendances.clock_out_note)
        `;
      }

      return NextResponse.json({
        message:
          action === "approve"
            ? existing.request_type === "koreksi_absensi"
              ? "Attendance correction approved and attendance record updated automatically."
              : "Request approved successfully."
            : "Request has been rejected.",
        request: updated[0],
      });
    }

    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  } catch (err) {
    console.error("PATCH /api/requests/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process request." },
      { status: 500 }
    );
  }
}
