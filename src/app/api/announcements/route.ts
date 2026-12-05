import { NextResponse } from "next/server";
import { getCurrentUser, getSessionAuth } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";
import { notifyAllActiveUsers } from "@/lib/notifications";
import type { AnnouncementCategory, AnnouncementPriority } from "@/lib/types";

export const dynamic = "force-dynamic";

const ALLOWED_CATEGORIES: AnnouncementCategory[] = ["info", "penting", "acara"];
const ALLOWED_PRIORITIES: AnnouncementPriority[] = ["critical", "warning", "normal"];

export async function GET() {
  try {
    const user = await getSessionAuth();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureDatabaseInitialized();
    const sql = getSql();
    const announcements = await sql`
      SELECT
        a.*,
        COALESCE(a.priority, 'normal') AS priority,
        u.name AS author_name
      FROM announcements a
      LEFT JOIN users u ON u.id = a.created_by
      ORDER BY
        a.is_pinned DESC,
        CASE COALESCE(a.priority, 'normal')
          WHEN 'critical' THEN 0
          WHEN 'warning' THEN 1
          ELSE 2
        END ASC,
        a.created_at DESC
      LIMIT 50
    `;

    return NextResponse.json({ announcements });
  } catch (err) {
    console.error("GET /api/announcements error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load announcements." },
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
    if (user.role !== "hrd") {
      return NextResponse.json(
        { error: "Only HR Admins can create announcements." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const title = String(body.title || "").trim().slice(0, 180);
    const content = String(body.content || "").trim();
    const rawCat = String(body.category || "info") as AnnouncementCategory;
    const category: AnnouncementCategory = ALLOWED_CATEGORIES.includes(rawCat)
      ? rawCat
      : "info";
    const rawPriority = String(body.priority || "normal") as AnnouncementPriority;
    const priority: AnnouncementPriority = ALLOWED_PRIORITIES.includes(rawPriority)
      ? rawPriority
      : "normal";
    const isPinned = Boolean(body.is_pinned);

    if (title.length < 3 || content.length < 5) {
      return NextResponse.json(
        { error: "Title (min. 3 chars) and announcement content (min. 5 chars) are required." },
        { status: 400 }
      );
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    const inserted = await sql`
      INSERT INTO announcements (title, content, category, priority, is_pinned, created_by)
      VALUES (${title}, ${content}, ${category}, ${priority}, ${isPinned}, ${user.id})
      RETURNING *
    `;

    const priorityPrefix =
      priority === "critical"
        ? "[CRITICAL] "
        : priority === "warning"
          ? "[WARNING] "
          : "";

    await notifyAllActiveUsers(
      {
        category: "announcement",
        title: `${priorityPrefix}Announcement: ${title}`,
        message: content.slice(0, 160),
        targetTab: "dashboard",
      },
      user.id
    );

    return NextResponse.json(
      {
        message: "Announcement published to the Home Dashboard.",
        announcement: inserted[0],
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/announcements error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create announcement." },
      { status: 500 }
    );
  }
}
