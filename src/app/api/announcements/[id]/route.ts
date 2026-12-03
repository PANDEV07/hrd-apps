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
    if (user.role !== "hrd") {
      return NextResponse.json(
        { error: "Only HR Admins can update announcements." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const annId = Number(id);
    if (!Number.isInteger(annId) || annId <= 0) {
      return NextResponse.json({ error: "Invalid ID." }, { status: 400 });
    }

    const body = await request.json();
    const isPinned = Boolean(body.is_pinned);

    await ensureDatabaseInitialized();
    const sql = getSql();

    const updated = await sql`
      UPDATE announcements
      SET is_pinned = ${isPinned}
      WHERE id = ${annId}
      RETURNING *
    `;

    if (updated.length === 0) {
      return NextResponse.json(
        { error: "Announcement not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: isPinned
        ? "Announcement pinned to the top."
        : "Announcement unpinned.",
      announcement: updated[0],
    });
  } catch (err) {
    console.error("PATCH /api/announcements/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update announcement." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "hrd") {
      return NextResponse.json(
        { error: "Only HR Admins can delete announcements." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const annId = Number(id);
    if (!Number.isInteger(annId) || annId <= 0) {
      return NextResponse.json({ error: "Invalid ID." }, { status: 400 });
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    await sql`DELETE FROM announcements WHERE id = ${annId}`;
    return NextResponse.json({ message: "Announcement deleted successfully." });
  } catch (err) {
    console.error("DELETE /api/announcements/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete announcement." },
      { status: 500 }
    );
  }
}
