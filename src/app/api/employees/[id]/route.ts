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
        { error: "Only HR Admins can manage employee records." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const targetId = Number(id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return NextResponse.json(
        { error: "Invalid employee ID." },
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
        { error: "Employee record not found." },
        { status: 404 }
      );
    }

    if (body.action === "reset_password") {
      const newPassword = String(body.new_password || "").trim();
      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: "New password must be at least 6 characters." },
          { status: 400 }
        );
      }
      const nextHash = hashPassword(newPassword);
      await sql`
        UPDATE users SET password_hash = ${nextHash} WHERE id = ${targetId}
      `;
      return NextResponse.json({
        message: "Employee password has been reset successfully.",
      });
    }

    if (body.action === "toggle_active") {
      const nextActive = Boolean(body.is_active);
      if (targetId === user.id && !nextActive) {
        return NextResponse.json(
          { error: "You cannot deactivate your own account." },
          { status: 400 }
        );
      }
      const updated = await sql`
        UPDATE users
        SET is_active = ${nextActive}
        WHERE id = ${targetId}
        RETURNING
          id, employee_code, name, email, role, department, position,
          annual_leave_quota, annual_leave_used, base_salary, allowance,
          overtime_rate_per_hour, late_penalty_per_day, is_active, created_at
      `;
      return NextResponse.json({
        message: nextActive
          ? "Employee account reactivated successfully."
          : "Employee account deactivated successfully.",
        employee: updated[0],
      });
    }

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
    const baseSalary = Math.max(0, Math.round(Number(body.base_salary ?? 5000000) || 0));
    const allowance = Math.max(0, Math.round(Number(body.allowance ?? 500000) || 0));
    const overtimeRate = Math.max(
      0,
      Math.round(Number(body.overtime_rate_per_hour ?? 35000) || 0)
    );
    const latePenalty = Math.max(
      0,
      Math.round(Number(body.late_penalty_per_day ?? 25000) || 0)
    );

    if (!employeeCode || !name || !email || !department || !position) {
      return NextResponse.json(
        { error: "Employee ID, name, email, department, and position are required." },
        { status: 400 }
      );
    }

    if (targetId === user.id && role !== "hrd") {
      return NextResponse.json(
        { error: "You cannot downgrade your own HR Admin role." },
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
        annual_leave_used = ${annualLeaveUsed},
        base_salary = ${baseSalary},
        allowance = ${allowance},
        overtime_rate_per_hour = ${overtimeRate},
        late_penalty_per_day = ${latePenalty}
      WHERE id = ${targetId}
      RETURNING
        id, employee_code, name, email, role, department, position,
        annual_leave_quota, annual_leave_used, base_salary, allowance,
        overtime_rate_per_hour, late_penalty_per_day, is_active, created_at
    `;

    return NextResponse.json({
      message: `Profile and salary details for ${name} updated successfully.`,
      employee: updated[0],
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update employee record.";
    if (message.includes("duplicate key") || message.includes("unique")) {
      return NextResponse.json(
        { error: "Employee ID or email is already in use by another employee." },
        { status: 409 }
      );
    }
    console.error("PATCH /api/employees/[id] error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
