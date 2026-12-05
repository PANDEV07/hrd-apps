import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";
import type { AnnouncementPriority } from "@/lib/types";

export const dynamic = "force-dynamic";

const ALLOWED_PRIORITIES: AnnouncementPriority[] = ["critical", "warning", "normal"];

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
    const hasPinned = typeof body.is_pinned === "boolean";
    const hasPriority =
      typeof body.priority === "string" &&
      ALLOWED_PRIORITIES.includes(body.priority as AnnouncementPriority);

    if (!hasPinned && !hasPriority) {
      return NextResponse.json(
        { error: "Provide is_pinned or a valid priority (critical, warning, normal)." },
        { status: 400 }
      );
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    const existing = await sql`SELECT * FROM announcements WHERE id = ${annId} LIMIT 1`;
    if (existing.length === 0) {
      return NextResponse.json(
        { error: "Announcement not found." },
        { status: 404 }
      );
    }

    const nextPinned = hasPinned
      ? Boolean(body.is_pinned)
      : Boolean(existing[0].is_pinned);
    const nextPriority = hasPriority
      ? (body.priority as AnnouncementPriority)
      : ((existing[0].priority as AnnouncementPriority) || "normal");

    const updated = await sql`
      UPDATE announcements
      SET is_pinned = ${nextPinned},
          priority = ${nextPriority}
      WHERE id = ${annId}
      RETURNING *
    `;

    const msg = hasPriority
      ? `Announcement status updated to ${nextPriority.toUpperCase()}.`
      : nextPinned
        ? "Announcement pinned to the top."
        : "Announcement unpinned.";

    return NextResponse.json({
      message: msg,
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
