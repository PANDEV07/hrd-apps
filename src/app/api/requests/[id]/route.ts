import { NextResponse } from "next/server";
import { getCurrentUser, getSessionAuth } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";
import { timeToMinutes } from "@/lib/time";
import { notifyAllHrd, notifyUsers } from "@/lib/notifications";
import {
  REQUEST_TYPE_LABELS,
  type CompanySettings,
  type RequestType,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getSessionAuth();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await context.params;
    const requestId = Number(id);
    if (!Number.isInteger(requestId) || requestId <= 0) {
      return NextResponse.json({ error: "Invalid request ID." }, { status: 400 });
    }

    const sql = getSql();
    const rows = await sql`
      SELECT
        r.id, r.user_id, r.attachment_name, r.attachment_data,
        u.manager_id, mgr.manager_id AS grand_manager_id
      FROM hr_requests r
      JOIN users u ON u.id = r.user_id
      LEFT JOIN users mgr ON mgr.id = u.manager_id
      WHERE r.id = ${requestId}
      LIMIT 1
    `;
    if (rows.length === 0) {
      return NextResponse.json({ error: "Request not found." }, { status: 404 });
    }
    const row = rows[0] as {
      id: number;
      user_id: number;
      attachment_name: string | null;
      attachment_data: string | null;
      manager_id: number | null;
      grand_manager_id: number | null;
    };
    const allowed =
      auth.role === "hrd" ||
      row.user_id === auth.id ||
      row.manager_id === auth.id ||
      row.grand_manager_id === auth.id;
    if (!allowed) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json({
      id: row.id,
      attachment_name: row.attachment_name,
      attachment_data: row.attachment_data,
    });
  } catch (err) {
    console.error("GET /api/requests/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load attachment." },
      { status: 500 }
    );
  }
}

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
        ? body.review_note.trim().slice(0, 500) || null
        : null;

    await ensureDatabaseInitialized();
    const sql = getSql();

    const rows = await sql`
      SELECT
        r.*,
        TO_CHAR(r.start_date, 'YYYY-MM-DD') AS start_date_str,
        u.name AS requester_name,
        u.manager_id AS requester_manager_id,
        m.name AS requester_manager_name,
        m.manager_id AS requester_grand_manager_id
      FROM hr_requests r
      JOIN users u ON u.id = r.user_id
      LEFT JOIN users m ON m.id = u.manager_id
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
      requester_name: string;
      requester_manager_id: number | null;
      requester_manager_name: string | null;
      requester_grand_manager_id: number | null;
      request_type: string;
      sub_category: string | null;
      start_date_str: string;
      total_days: number;
      requested_time: string | null;
      end_time: string | null;
      reason: string;
      status: string;
    };

    const isOpen =
      existing.status === "pending" ||
      existing.status === "pending_manager" ||
      existing.status === "pending_hr";

    if (!isOpen) {
      return NextResponse.json(
        { error: "This request has already been finalized." },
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

    if (action !== "approve" && action !== "reject") {
      return NextResponse.json({ error: "Invalid action." }, { status: 400 });
    }

    const isDirectManager =
      existing.requester_manager_id === user.id ||
      existing.requester_grand_manager_id === user.id;
    const isHrd = user.role === "hrd";

    // =========================================================================
    // STAGE 1: MANAGER APPROVAL (Staff -> Manager)
    // =========================================================================
    if (existing.status === "pending_manager" || existing.status === "pending") {
      if (!isDirectManager) {
        if (isHrd && existing.requester_manager_id) {
          return NextResponse.json(
            {
              error: `Requires Step 1 approval from Direct Manager (${existing.requester_manager_name || "Manager"}) first before HR can give final approval.`,
            },
            { status: 403 }
          );
        }
        return NextResponse.json(
          {
            error:
              "Only the requester's direct manager can perform Step 1 approval.",
          },
          { status: 403 }
        );
      }

      if (action === "reject") {
        const updated = await sql`
          UPDATE hr_requests
          SET
            manager_status = 'rejected',
            manager_reviewed_by = ${user.id},
            manager_reviewed_at = NOW(),
            manager_note = ${reviewNote},
            status = 'rejected'
          WHERE id = ${requestId}
          RETURNING *, TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date, TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date
        `;
        const typeLabel =
          REQUEST_TYPE_LABELS[existing.request_type as RequestType] ||
          existing.request_type;
        await notifyUsers([
          {
            userId: existing.user_id,
            category: "request",
            title: `${typeLabel} Rejected (Step 1)`,
            message: `${user.name} rejected your ${typeLabel} (${existing.start_date_str})${reviewNote ? `: "${reviewNote}"` : "."}`,
            targetTab: "leave",
          },
        ]);
        return NextResponse.json({
          message: "Request rejected at Step 1 (Manager Review).",
          request: updated[0],
        });
      }

      // Manager Approved -> Advance to Step 2 (HR Final Approval)
      const updated = await sql`
        UPDATE hr_requests
        SET
          manager_status = 'approved',
          manager_reviewed_by = ${user.id},
          manager_reviewed_at = NOW(),
          manager_note = ${reviewNote},
          status = 'pending_hr'
        WHERE id = ${requestId}
        RETURNING *, TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date, TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date
      `;

      const typeLabel =
        REQUEST_TYPE_LABELS[existing.request_type as RequestType] ||
        existing.request_type;
      await Promise.all([
        notifyUsers([
          {
            userId: existing.user_id,
            category: "request",
            title: `Step 1 Approved (1/2) — ${typeLabel}`,
            message: `${user.name} approved Step 1 of your ${typeLabel} (${existing.start_date_str}). Now awaiting HR Admin final approval.`,
            targetTab: "leave",
          },
        ]),
        notifyAllHrd({
          category: "request",
          title: `Step 2 HR Approval: ${existing.requester_name}`,
          message: `${user.name} approved Step 1 for ${existing.requester_name}'s ${typeLabel} (${existing.start_date_str}). Ready for HR final approval.`,
          targetTab: "hrd",
          targetSubTab: "approvals",
        }),
      ]);

      return NextResponse.json({
        message:
          "Step 1/2 approved by Manager! Forwarded to HR Admin for final approval.",
        request: updated[0],
      });
    }

    // =========================================================================
    // STAGE 2: HR ADMIN FINAL APPROVAL (Manager -> HR)
    // =========================================================================
    if (existing.status === "pending_hr") {
      if (!isHrd) {
        return NextResponse.json(
          {
            error:
              "Step 1 is complete. Only HR Admin can perform Step 2 final approval.",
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
          ? `${existing.start_date_str}T${existing.requested_time}:00+08:00`
          : null;
        const clockInStatus = existing.requested_time
          ? timeToMinutes(existing.requested_time) > startMinutes + tolerance
            ? "late"
            : "on_time"
          : null;

        const clockOutIso = existing.end_time
          ? `${existing.start_date_str}T${existing.end_time}:00+08:00`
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
            clock_out_at, clock_out_address, clock_out_status, clock_out_note, work_mode,
            approval_status, approved_by, approved_at, approval_note
          )
          VALUES (
            ${existing.user_id}, ${existing.start_date_str}::date,
            ${clockInIso}::timestamptz, ${clockInIso ? correctionLabel : null}, ${clockInStatus}, ${clockInIso ? existing.reason : null},
            ${clockOutIso}::timestamptz, ${clockOutIso ? correctionLabel : null}, ${clockOutStatus}, ${clockOutIso ? existing.reason : null},
            'WFO', 'approved', ${user.id}, NOW(), 'Approved via Attendance Correction'
          )
          ON CONFLICT (user_id, work_date) DO UPDATE SET
            clock_in_at = COALESCE(EXCLUDED.clock_in_at, attendances.clock_in_at),
            clock_in_address = COALESCE(EXCLUDED.clock_in_address, attendances.clock_in_address),
            clock_in_status = COALESCE(EXCLUDED.clock_in_status, attendances.clock_in_status),
            clock_in_note = COALESCE(EXCLUDED.clock_in_note, attendances.clock_in_note),
            clock_out_at = COALESCE(EXCLUDED.clock_out_at, attendances.clock_out_at),
            clock_out_address = COALESCE(EXCLUDED.clock_out_address, attendances.clock_out_address),
            clock_out_status = COALESCE(EXCLUDED.clock_out_status, attendances.clock_out_status),
            clock_out_note = COALESCE(EXCLUDED.clock_out_note, attendances.clock_out_note),
            approval_status = 'approved',
            approved_by = ${user.id},
            approved_at = NOW()
        `;
      }

      const typeLabel =
        REQUEST_TYPE_LABELS[existing.request_type as RequestType] ||
        existing.request_type;
      await notifyUsers([
        {
          userId: existing.user_id,
          category: "request",
          title:
            action === "approve"
              ? `${typeLabel} Approved (2/2)`
              : `${typeLabel} Rejected (Step 2 HR)`,
          message:
            action === "approve"
              ? `HR Admin (${user.name}) finalized approval for your ${typeLabel} (${existing.start_date_str}).`
              : `HR Admin (${user.name}) rejected your ${typeLabel} (${existing.start_date_str})${reviewNote ? `: "${reviewNote}"` : "."}`,
          targetTab: "leave",
        },
      ]);

      return NextResponse.json({
        message:
          action === "approve"
            ? existing.request_type === "koreksi_absensi"
              ? "Step 2/2 final approval complete! Attendance record updated automatically."
              : "Step 2/2 final approval complete! Request is now Approved."
            : "Request rejected at Step 2 (HR Final Review).",
        request: updated[0],
      });
    }

    return NextResponse.json({ error: "Invalid request state." }, { status: 400 });
  } catch (err) {
    console.error("PATCH /api/requests/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process request." },
      { status: 500 }
    );
  }
}
