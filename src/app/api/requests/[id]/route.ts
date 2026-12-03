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
    const requestId = Number(id);
    if (!Number.isInteger(requestId) || requestId <= 0) {
      return NextResponse.json({ error: "ID pengajuan tidak valid." }, { status: 400 });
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
      SELECT * FROM hr_requests WHERE id = ${requestId} LIMIT 1
    `;
    if (rows.length === 0) {
      return NextResponse.json(
        { error: "Pengajuan tidak ditemukan." },
        { status: 404 }
      );
    }

    const existing = rows[0] as {
      id: number;
      user_id: number;
      request_type: string;
      sub_category: string | null;
      total_days: number;
      status: string;
    };

    if (existing.status !== "pending") {
      return NextResponse.json(
        { error: "Pengajuan ini sudah diproses sebelumnya." },
        { status: 409 }
      );
    }

    if (action === "cancel") {
      if (existing.user_id !== user.id && user.role !== "hrd") {
        return NextResponse.json(
          { error: "Anda tidak memiliki izin membatalkan pengajuan ini." },
          { status: 403 }
        );
      }

      const updated = await sql`
        UPDATE hr_requests
        SET status = 'cancelled', reviewed_at = NOW(), review_note = 'Dibatalkan oleh pemohon'
        WHERE id = ${requestId}
        RETURNING *, TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date, TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date
      `;
      return NextResponse.json({
        message: "Pengajuan berhasil dibatalkan.",
        request: updated[0],
      });
    }

    if (action === "approve" || action === "reject") {
      if (user.role !== "hrd") {
        return NextResponse.json(
          { error: "Hanya Admin HRD yang dapat menyetujui atau menolak pengajuan." },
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

      // Automatically deduct annual leave quota when Cuti Tahunan is approved
      if (
        action === "approve" &&
        existing.request_type === "cuti" &&
        (existing.sub_category === "Cuti Tahunan" || !existing.sub_category)
      ) {
        await sql`
          UPDATE users
          SET annual_leave_used = annual_leave_used + ${existing.total_days}
          WHERE id = ${existing.user_id}
        `;
      }

      return NextResponse.json({
        message:
          action === "approve"
            ? "Pengajuan berhasil disetujui."
            : "Pengajuan telah ditolak.",
        request: updated[0],
      });
    }

    return NextResponse.json({ error: "Aksi tidak valid." }, { status: 400 });
  } catch (err) {
    console.error("PATCH /api/requests/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memproses pengajuan." },
      { status: 500 }
    );
  }
}
