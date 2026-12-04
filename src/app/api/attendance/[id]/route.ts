import { NextResponse } from "next/server";
import { getCurrentUser, getSessionAuth } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";
import { notifyAllHrd, notifyUsers } from "@/lib/notifications";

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
    const attendanceId = Number(id);
    if (!Number.isInteger(attendanceId) || attendanceId <= 0) {
      return NextResponse.json(
        { error: "Invalid attendance ID." },
        { status: 400 }
      );
    }

    const sql = getSql();
    const rows = await sql`
      SELECT
        a.id, a.user_id, a.clock_in_photo, a.clock_out_photo,
        u.manager_id, mgr.manager_id AS grand_manager_id
      FROM attendances a
      JOIN users u ON u.id = a.user_id
      LEFT JOIN users mgr ON mgr.id = u.manager_id
      WHERE a.id = ${attendanceId}
      LIMIT 1
    `;
    if (rows.length === 0) {
      return NextResponse.json(
        { error: "Attendance record not found." },
        { status: 404 }
      );
    }
    const row = rows[0] as {
      id: number;
      user_id: number;
      clock_in_photo: string | null;
      clock_out_photo: string | null;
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
      clock_in_photo: row.clock_in_photo,
      clock_out_photo: row.clock_out_photo,
    });
  } catch (err) {
    console.error("GET /api/attendance/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load attendance photos." },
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
    const attendanceId = Number(id);
    if (!Number.isInteger(attendanceId) || attendanceId <= 0) {
      return NextResponse.json(
        { error: "Invalid attendance ID." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const action = body.action as "approve" | "reject";
    const approvalNote =
      typeof body.approval_note === "string"
        ? body.approval_note.trim().slice(0, 500) || null
        : null;

    if (action !== "approve" && action !== "reject") {
      return NextResponse.json(
        { error: "Invalid approval action." },
        { status: 400 }
      );
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    const rows = await sql`
      SELECT
        a.id,
        a.user_id,
        TO_CHAR(a.work_date, 'YYYY-MM-DD') AS work_date_str,
        a.approval_status,
        u.name AS employee_name,
        u.manager_id,
        m.name AS manager_name,
        m.manager_id AS grand_manager_id
      FROM attendances a
      JOIN users u ON u.id = a.user_id
      LEFT JOIN users m ON m.id = u.manager_id
      WHERE a.id = ${attendanceId}
      LIMIT 1
    `;

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "Attendance record not found." },
        { status: 404 }
      );
    }

    const target = rows[0] as {
      id: number;
      user_id: number;
      work_date_str: string;
      approval_status: string;
      employee_name: string;
      manager_id: number | null;
      manager_name: string | null;
      grand_manager_id: number | null;
    };

    const isDirectManager =
      target.manager_id === user.id || target.grand_manager_id === user.id;
    const isHrd = user.role === "hrd";

    // =========================================================================
    // STAGE 1: MANAGER VERIFICATION (Staff -> Manager)
    // =========================================================================
    if (
      target.approval_status === "pending_manager" ||
      target.approval_status === "pending"
    ) {
      if (!isDirectManager) {
        if (isHrd && target.manager_id) {
          return NextResponse.json(
            {
              error: `Attendance requires Step 1 approval from Direct Manager (${target.manager_name || "Manager"}) first before HR can finalize it.`,
            },
            { status: 403 }
          );
        }
        return NextResponse.json(
          {
            error:
              "Only the employee's direct manager can perform Step 1 attendance verification.",
          },
          { status: 403 }
        );
      }

      if (action === "reject") {
        const updated = await sql`
          UPDATE attendances
          SET
            manager_approval_status = 'rejected',
            manager_approved_by = ${user.id},
            manager_approved_at = NOW(),
            manager_approval_note = ${approvalNote},
            approval_status = 'rejected'
          WHERE id = ${attendanceId}
          RETURNING *, TO_CHAR(work_date, 'YYYY-MM-DD') AS work_date
        `;
        await notifyUsers([
          {
            userId: target.user_id,
            category: "attendance",
            title: "Attendance Rejected (Step 1)",
            message: `${user.name} rejected your attendance on ${target.work_date_str}${approvalNote ? `: "${approvalNote}"` : "."}`,
            targetTab: "attendance",
          },
        ]);
        return NextResponse.json({
          message: "Attendance rejected at Step 1 (Manager Review).",
          record: updated[0],
        });
      }

      const updated = await sql`
        UPDATE attendances
        SET
          manager_approval_status = 'approved',
          manager_approved_by = ${user.id},
          manager_approved_at = NOW(),
          manager_approval_note = ${approvalNote},
          approval_status = 'pending_hr'
        WHERE id = ${attendanceId}
        RETURNING *, TO_CHAR(work_date, 'YYYY-MM-DD') AS work_date
      `;
      await Promise.all([
        notifyUsers([
          {
            userId: target.user_id,
            category: "attendance",
            title: "Attendance Step 1 Approved (1/2)",
            message: `${user.name} verified your attendance on ${target.work_date_str}. Forwarded to HR Admin.`,
            targetTab: "attendance",
          },
        ]),
        notifyAllHrd({
          category: "attendance",
          title: `Step 2 HR Attendance: ${target.employee_name}`,
          message: `${user.name} verified ${target.employee_name}'s attendance on ${target.work_date_str}. Ready for HR final approval.`,
          targetTab: "hrd",
          targetSubTab: "attendance",
        }),
      ]);
      return NextResponse.json({
        message:
          "Step 1/2 approved by Manager! Forwarded to HR Admin for final approval.",
        record: updated[0],
      });
    }

    // =========================================================================
    // STAGE 2: HR ADMIN FINAL APPROVAL (Manager -> HR)
    // =========================================================================
    if (target.approval_status === "pending_hr") {
      if (!isHrd) {
        return NextResponse.json(
          {
            error:
              "Step 1 is complete. Only HR Admin can perform Step 2 final attendance approval.",
          },
          { status: 403 }
        );
      }

      const nextStatus = action === "approve" ? "approved" : "rejected";

      const updated = await sql`
        UPDATE attendances
        SET
          approval_status = ${nextStatus},
          approved_by = ${user.id},
          approved_at = NOW(),
          approval_note = ${approvalNote}
        WHERE id = ${attendanceId}
        RETURNING *, TO_CHAR(work_date, 'YYYY-MM-DD') AS work_date
      `;

      await notifyUsers([
        {
          userId: target.user_id,
          category: "attendance",
          title:
            action === "approve"
              ? "Attendance Approved (2/2)"
              : "Attendance Rejected (Step 2 HR)",
          message:
            action === "approve"
              ? `HR Admin (${user.name}) finalized your attendance on ${target.work_date_str}.`
              : `HR Admin (${user.name}) rejected your attendance on ${target.work_date_str}${approvalNote ? `: "${approvalNote}"` : "."}`,
          targetTab: "attendance",
        },
      ]);

      return NextResponse.json({
        message:
          action === "approve"
            ? "Step 2/2 final approval complete! Attendance is now Approved."
            : "Attendance rejected at Step 2 (HR Final Review).",
        record: updated[0],
      });
    }

    return NextResponse.json(
      { error: "This attendance record has already been finalized." },
      { status: 409 }
    );
  } catch (err) {
    console.error("PATCH /api/attendance/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to review attendance." },
      { status: 500 }
    );
  }
}
