import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";
import type { AnnouncementCategory } from "@/lib/types";

export const dynamic = "force-dynamic";

const ALLOWED_CATEGORIES: AnnouncementCategory[] = ["info", "penting", "acara"];

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureDatabaseInitialized();
    const sql = getSql();
    const announcements = await sql`
      SELECT
        a.*,
        u.name AS author_name
      FROM announcements a
      LEFT JOIN users u ON u.id = a.created_by
      ORDER BY a.is_pinned DESC, a.created_at DESC
      LIMIT 50
    `;

    return NextResponse.json({ announcements });
  } catch (err) {
    console.error("GET /api/announcements error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat pengumuman." },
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
        { error: "Hanya Admin HRD yang dapat membuat pengumuman." },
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
    const isPinned = Boolean(body.is_pinned);

    if (title.length < 3 || content.length < 5) {
      return NextResponse.json(
        { error: "Judul (min. 3 karakter) dan isi pengumuman (min. 5 karakter) wajib diisi." },
        { status: 400 }
      );
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    const inserted = await sql`
      INSERT INTO announcements (title, content, category, is_pinned, created_by)
      VALUES (${title}, ${content}, ${category}, ${isPinned}, ${user.id})
      RETURNING *
    `;

    return NextResponse.json(
      {
        message: "Pengumuman berhasil dipublikasikan ke Beranda.",
        announcement: inserted[0],
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/announcements error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal membuat pengumuman." },
      { status: 500 }
    );
  }
}
