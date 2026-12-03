import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";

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
        u.manager_id
      FROM attendances a
      JOIN users u ON u.id = a.user_id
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
      manager_id: number | null;
    };

    const isDirectManager = target.manager_id === user.id;
    const isHrd = user.role === "hrd";

    if (!isDirectManager && !isHrd) {
      return NextResponse.json(
        {
          error:
            "Only the employee's direct manager or HR Admin can approve or reject attendance.",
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

    return NextResponse.json({
      message:
        action === "approve"
          ? "Attendance record approved."
          : "Attendance record rejected.",
      record: updated[0],
    });
  } catch (err) {
    console.error("PATCH /api/attendance/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to review attendance." },
      { status: 500 }
    );
  }
}
