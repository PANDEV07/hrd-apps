import { NextResponse } from "next/server";
import { getCurrentUser, hashPassword, verifyPassword } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const currentPassword = String(body.current_password || "");
    const newPassword = String(body.new_password || "");

    if (!currentPassword || newPassword.length < 6) {
      return NextResponse.json(
        {
          error:
            "Current password is required and new password must be at least 6 characters.",
        },
        { status: 400 }
      );
    }

    if (currentPassword === newPassword) {
      return NextResponse.json(
        { error: "New password must be different from your current password." },
        { status: 400 }
      );
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    const rows = await sql`
      SELECT password_hash FROM users WHERE id = ${user.id} LIMIT 1
    `;
    const storedHash = rows[0]?.password_hash as string | undefined;
    if (!storedHash || !verifyPassword(currentPassword, storedHash)) {
      return NextResponse.json(
        { error: "Current password is incorrect." },
        { status: 400 }
      );
    }

    const nextHash = hashPassword(newPassword);
    await sql`
      UPDATE users SET password_hash = ${nextHash} WHERE id = ${user.id}
    `;

    return NextResponse.json({
      message: "Password updated successfully.",
    });
  } catch (err) {
    console.error("POST /api/auth/change-password error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update password." },
      { status: 500 }
    );
  }
}
