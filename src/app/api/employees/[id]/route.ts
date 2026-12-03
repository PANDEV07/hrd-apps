import { NextResponse } from "next/server";
import { getCurrentUser, hashPassword } from "@/lib/auth";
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
        { error: "Hanya Admin HRD yang dapat mengelola data karyawan." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const targetId = Number(id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return NextResponse.json(
        { error: "ID karyawan tidak valid." },
        { status: 400 }
      );
    }

    const body = await request.json();
    await ensureDatabaseInitialized();
    const sql = getSql();

    const existingRows = await sql`
      SELECT * FROM users WHERE id = ${targetId} LIMIT 1
    `;
    if (existingRows.length === 0) {
      return NextResponse.json(
        { error: "Data karyawan tidak ditemukan." },
        { status: 404 }
      );
    }

    // Mode 1: Reset Password
    if (body.action === "reset_password") {
      const newPassword = String(body.new_password || "").trim();
      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: "Password baru minimal 6 karakter." },
          { status: 400 }
        );
      }
      const nextHash = hashPassword(newPassword);
      await sql`
        UPDATE users SET password_hash = ${nextHash} WHERE id = ${targetId}
      `;
      return NextResponse.json({
        message: "Password karyawan berhasil direset.",
      });
    }

    // Mode 2: Toggle Active / Inactive
    if (body.action === "toggle_active") {
      const nextActive = Boolean(body.is_active);
      if (targetId === user.id && !nextActive) {
        return NextResponse.json(
          { error: "Anda tidak dapat menonaktifkan akun Anda sendiri." },
          { status: 400 }
        );
      }
      const updated = await sql`
        UPDATE users
        SET is_active = ${nextActive}
        WHERE id = ${targetId}
        RETURNING
          id, employee_code, name, email, role, department, position,
          annual_leave_quota, annual_leave_used, is_active, created_at
      `;
      return NextResponse.json({
        message: nextActive
          ? "Akun karyawan berhasil diaktifkan kembali."
          : "Akun karyawan berhasil dinonaktifkan.",
        employee: updated[0],
      });
    }

    // Mode 3: Edit Employee Profile
    const employeeCode = String(body.employee_code || "").trim().toUpperCase();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const role = body.role === "hrd" ? "hrd" : "employee";
    const department = String(body.department || "").trim();
    const position = String(body.position || "").trim();
    const annualLeaveQuota = Math.max(
      0,
      Math.min(60, Number(body.annual_leave_quota ?? 12))
    );
    const annualLeaveUsed = Math.max(
      0,
      Math.min(60, Number(body.annual_leave_used ?? 0))
    );

    if (!employeeCode || !name || !email || !department || !position) {
      return NextResponse.json(
        { error: "NIP, nama, email, departemen, dan jabatan wajib diisi." },
        { status: 400 }
      );
    }

    if (targetId === user.id && role !== "hrd") {
      return NextResponse.json(
        { error: "Anda tidak dapat menurunkan peran Admin HRD milik sendiri." },
        { status: 400 }
      );
    }

    const updated = await sql`
      UPDATE users
      SET
        employee_code = ${employeeCode},
        name = ${name},
        email = ${email},
        role = ${role},
        department = ${department},
        position = ${position},
        annual_leave_quota = ${annualLeaveQuota},
        annual_leave_used = ${annualLeaveUsed}
      WHERE id = ${targetId}
      RETURNING
        id, employee_code, name, email, role, department, position,
        annual_leave_quota, annual_leave_used, is_active, created_at
    `;

    return NextResponse.json({
      message: `Data karyawan ${name} berhasil diperbarui.`,
      employee: updated[0],
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memperbarui data karyawan.";
    if (message.includes("duplicate key") || message.includes("unique")) {
      return NextResponse.json(
        { error: "NIP atau email sudah digunakan karyawan lain." },
        { status: 409 }
      );
    }
    console.error("PATCH /api/employees/[id] error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
