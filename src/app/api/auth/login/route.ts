import { NextResponse } from "next/server";
import { ensureDatabaseInitialized, getSql, isDatabaseConfigured } from "@/lib/db";
import { setSessionCookie, verifyPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (!isDatabaseConfigured()) {
      return NextResponse.json(
        {
          error:
            "DATABASE_URL Neon belum diatur. Silakan tambahkan DATABASE_URL di file .env.local atau Environment Variables Vercel.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email dan password wajib diisi." },
        { status: 400 }
      );
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    const rows = await sql`
      SELECT
        id, employee_code, name, email, password_hash, role,
        department, position, annual_leave_quota, annual_leave_used, is_active
      FROM users
      WHERE LOWER(email) = ${email}
      LIMIT 1
    `;

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "Email atau password tidak sesuai." },
        { status: 401 }
      );
    }

    const user = rows[0] as {
      id: number;
      employee_code: string;
      name: string;
      email: string;
      password_hash: string;
      role: string;
      department: string;
      position: string;
      annual_leave_quota: number;
      annual_leave_used: number;
      is_active: boolean;
    };

    if (!user.is_active) {
      return NextResponse.json(
        { error: "Akun Anda sedang dinonaktifkan. Hubungi HRD." },
        { status: 403 }
      );
    }

    if (!verifyPassword(password, user.password_hash)) {
      return NextResponse.json(
        { error: "Email atau password tidak sesuai." },
        { status: 401 }
      );
    }

    await setSessionCookie(user.id, user.role);

    return NextResponse.json({
      user: {
        id: user.id,
        employee_code: user.employee_code,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        position: user.position,
        annual_leave_quota: user.annual_leave_quota,
        annual_leave_used: user.annual_leave_used,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat proses login.",
      },
      { status: 500 }
    );
  }
}
