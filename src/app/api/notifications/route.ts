import { NextResponse } from "next/server";
import { getSessionAuth } from "@/lib/auth";
import { getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await getSessionAuth();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const sql = getSql();
    const [notifications, unreadRows] = await Promise.all([
      sql`
        SELECT id, user_id, category, title, message, target_tab, target_sub_tab, is_read, created_at
        FROM notifications
        WHERE user_id = ${auth.id}
        ORDER BY created_at DESC
        LIMIT 30
      `,
      sql`
        SELECT COUNT(*)::int AS total
        FROM notifications
        WHERE user_id = ${auth.id} AND is_read = FALSE
      `,
    ]);

    return NextResponse.json({
      notifications,
      unreadCount: (unreadRows[0] as { total?: number })?.total ?? 0,
    });
  } catch (err) {
    console.error("GET /api/notifications error:", err);
    return NextResponse.json(
      { error: "Failed to load notifications." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await getSessionAuth();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const sql = getSql();

    if (body.action === "mark_all_read") {
      await sql`
        UPDATE notifications
        SET is_read = TRUE
        WHERE user_id = ${auth.id} AND is_read = FALSE
      `;
      return NextResponse.json({ message: "All notifications marked as read." });
    }

    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Invalid notification ID." }, { status: 400 });
    }

    await sql`
      UPDATE notifications
      SET is_read = TRUE
      WHERE id = ${id} AND user_id = ${auth.id}
    `;

    return NextResponse.json({ message: "Notification marked as read." });
  } catch (err) {
    console.error("PATCH /api/notifications error:", err);
    return NextResponse.json(
      { error: "Failed to update notification." },
      { status: 500 }
    );
  }
}
