import { NextResponse } from "next/server";
import { getCurrentUser, hashPassword } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "hrd") {
      return NextResponse.json(
        { error: "Akses khusus Admin HRD." },
        { status: 403 }
      );
    }

    await ensureDatabaseInitialized();
    const sql = getSql();
    const employees = await sql`
      SELECT
        id,
        employee_code,
        name,
        email,
        role,
        department,
        position,
        annual_leave_quota,
        annual_leave_used,
        is_active,
        created_at
      FROM users
      ORDER BY role DESC, name ASC
    `;

    return NextResponse.json({ employees });
  } catch (err) {
    console.error("GET /api/employees error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat data karyawan." },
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
        { error: "Hanya Admin HRD yang dapat menambahkan karyawan." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const employeeCode = String(body.employee_code || "").trim().toUpperCase();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "").trim();
    const role = body.role === "hrd" ? "hrd" : "employee";
    const department = String(body.department || "").trim();
    const position = String(body.position || "").trim();
    const annualLeaveQuota = Math.max(
      0,
      Math.min(60, Number(body.annual_leave_quota ?? 12) || 12)
    );

    if (!employeeCode || !name || !email || password.length < 6 || !department || !position) {
      return NextResponse.json(
        {
          error:
            "Semua field wajib diisi dan password minimal 6 karakter.",
        },
        { status: 400 }
      );
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    const passwordHash = hashPassword(password);
    const inserted = await sql`
      INSERT INTO users (
        employee_code, name, email, password_hash, role, department, position, annual_leave_quota
      )
      VALUES (
        ${employeeCode}, ${name}, ${email}, ${passwordHash}, ${role}, ${department}, ${position}, ${annualLeaveQuota}
      )
      RETURNING
        id, employee_code, name, email, role, department, position, annual_leave_quota, annual_leave_used, is_active, created_at
    `;

    return NextResponse.json(
      {
        message: `Akun karyawan ${name} berhasil dibuat.`,
        employee: inserted[0],
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menambahkan karyawan.";
    if (message.includes("duplicate key") || message.includes("unique")) {
      return NextResponse.json(
        { error: "NIP atau email sudah terdaftar." },
        { status: 409 }
      );
    }
    console.error("POST /api/employees error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
