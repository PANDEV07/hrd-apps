import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";

const databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;

if (!databaseUrl) {
  console.error(
    "ERROR: DATABASE_URL tidak ditemukan. Pastikan file .env.local sudah diisi dengan connection string Neon Postgres."
  );
  process.exit(1);
}

const sql = neon(databaseUrl);

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

async function main() {
  console.log("Menghubungkan ke Neon Postgres dan menginisialisasi skema HRD...");

  await sql`
    CREATE TABLE IF NOT EXISTS company_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      company_name VARCHAR(120) NOT NULL DEFAULT 'PT Nusantara Digital Sejahtera',
      office_name VARCHAR(120) NOT NULL DEFAULT 'Kantor Pusat Jakarta',
      office_lat DOUBLE PRECISION NOT NULL DEFAULT -6.175392,
      office_lng DOUBLE PRECISION NOT NULL DEFAULT 106.827153,
      office_radius_m INTEGER NOT NULL DEFAULT 250,
      work_start_time VARCHAR(5) NOT NULL DEFAULT '08:00',
      late_tolerance_minutes INTEGER NOT NULL DEFAULT 15,
      work_end_time VARCHAR(5) NOT NULL DEFAULT '17:00',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      employee_code VARCHAR(32) UNIQUE NOT NULL,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(160) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role VARCHAR(20) NOT NULL CHECK (role IN ('employee', 'hrd')),
      department VARCHAR(80) NOT NULL,
      position VARCHAR(80) NOT NULL,
      annual_leave_quota INTEGER NOT NULL DEFAULT 12,
      annual_leave_used INTEGER NOT NULL DEFAULT 0,
      base_salary INTEGER NOT NULL DEFAULT 5000000,
      allowance INTEGER NOT NULL DEFAULT 500000,
      overtime_rate_per_hour INTEGER NOT NULL DEFAULT 35000,
      late_penalty_per_day INTEGER NOT NULL DEFAULT 25000,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS base_salary INTEGER NOT NULL DEFAULT 5000000`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS allowance INTEGER NOT NULL DEFAULT 500000`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS overtime_rate_per_hour INTEGER NOT NULL DEFAULT 35000`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS late_penalty_per_day INTEGER NOT NULL DEFAULT 25000`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS manager_id INTEGER REFERENCES users(id) ON DELETE SET NULL`;

  await sql`
    CREATE TABLE IF NOT EXISTS attendances (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      work_date DATE NOT NULL,
      clock_in_at TIMESTAMPTZ,
      clock_in_lat DOUBLE PRECISION,
      clock_in_lng DOUBLE PRECISION,
      clock_in_address TEXT,
      clock_in_distance_m INTEGER,
      clock_in_photo TEXT,
      clock_in_status VARCHAR(20),
      clock_in_note TEXT,
      clock_out_at TIMESTAMPTZ,
      clock_out_lat DOUBLE PRECISION,
      clock_out_lng DOUBLE PRECISION,
      clock_out_address TEXT,
      clock_out_distance_m INTEGER,
      clock_out_photo TEXT,
      clock_out_status VARCHAR(20),
      clock_out_note TEXT,
      work_mode VARCHAR(20) NOT NULL DEFAULT 'WFO',
      approval_status VARCHAR(20) NOT NULL DEFAULT 'pending',
      approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      approved_at TIMESTAMPTZ,
      approval_note TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, work_date)
    )
  `;

  await sql`ALTER TABLE attendances ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) NOT NULL DEFAULT 'pending_manager'`;
  await sql`ALTER TABLE attendances ADD COLUMN IF NOT EXISTS manager_approval_status VARCHAR(20) NOT NULL DEFAULT 'pending'`;
  await sql`ALTER TABLE attendances ADD COLUMN IF NOT EXISTS manager_approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL`;
  await sql`ALTER TABLE attendances ADD COLUMN IF NOT EXISTS manager_approved_at TIMESTAMPTZ`;
  await sql`ALTER TABLE attendances ADD COLUMN IF NOT EXISTS manager_approval_note TEXT`;
  await sql`ALTER TABLE attendances ADD COLUMN IF NOT EXISTS approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL`;
  await sql`ALTER TABLE attendances ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ`;
  await sql`ALTER TABLE attendances ADD COLUMN IF NOT EXISTS approval_note TEXT`;
  await sql`ALTER TABLE attendances DROP CONSTRAINT IF EXISTS attendances_approval_status_check`;
  await sql`
    ALTER TABLE attendances
    ADD CONSTRAINT attendances_approval_status_check CHECK (
      approval_status IN ('pending', 'pending_manager', 'pending_hr', 'approved', 'rejected')
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS hr_requests (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      request_type VARCHAR(30) NOT NULL,
      sub_category VARCHAR(60),
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      total_days INTEGER NOT NULL DEFAULT 1,
      requested_time VARCHAR(10),
      end_time VARCHAR(10),
      duration_hours DOUBLE PRECISION,
      reason TEXT NOT NULL,
      attachment_name VARCHAR(255),
      attachment_data TEXT,
      status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (
        status IN ('pending', 'approved', 'rejected', 'cancelled')
      ),
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TIMESTAMPTZ,
      review_note TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`ALTER TABLE hr_requests ADD COLUMN IF NOT EXISTS end_time VARCHAR(10)`;
  await sql`ALTER TABLE hr_requests ADD COLUMN IF NOT EXISTS duration_hours DOUBLE PRECISION`;
  await sql`ALTER TABLE hr_requests ADD COLUMN IF NOT EXISTS manager_status VARCHAR(20) NOT NULL DEFAULT 'pending'`;
  await sql`ALTER TABLE hr_requests ADD COLUMN IF NOT EXISTS manager_reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL`;
  await sql`ALTER TABLE hr_requests ADD COLUMN IF NOT EXISTS manager_reviewed_at TIMESTAMPTZ`;
  await sql`ALTER TABLE hr_requests ADD COLUMN IF NOT EXISTS manager_note TEXT`;
  await sql`ALTER TABLE hr_requests DROP CONSTRAINT IF EXISTS hr_requests_status_check`;
  await sql`
    ALTER TABLE hr_requests
    ADD CONSTRAINT hr_requests_status_check CHECK (
      status IN ('pending', 'pending_manager', 'pending_hr', 'approved', 'rejected', 'cancelled')
    )
  `;
  await sql`ALTER TABLE hr_requests DROP CONSTRAINT IF EXISTS hr_requests_request_type_check`;
  await sql`
    ALTER TABLE hr_requests
    ADD CONSTRAINT hr_requests_request_type_check CHECK (
      request_type IN (
        'cuti',
        'sakit',
        'izin_pulang_cepat',
        'izin_datang_terlambat',
        'lembur',
        'koreksi_absensi'
      )
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS announcements (
      id SERIAL PRIMARY KEY,
      title VARCHAR(180) NOT NULL,
      content TEXT NOT NULL,
      category VARCHAR(20) NOT NULL DEFAULT 'info' CHECK (
        category IN ('info', 'penting', 'acara')
      ),
      is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS payrolls (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      period_month VARCHAR(7) NOT NULL,
      base_salary INTEGER NOT NULL DEFAULT 0,
      allowance INTEGER NOT NULL DEFAULT 0,
      overtime_hours DOUBLE PRECISION NOT NULL DEFAULT 0,
      overtime_pay INTEGER NOT NULL DEFAULT 0,
      bonus INTEGER NOT NULL DEFAULT 0,
      late_count INTEGER NOT NULL DEFAULT 0,
      late_deduction INTEGER NOT NULL DEFAULT 0,
      bpjs_deduction INTEGER NOT NULL DEFAULT 0,
      other_deduction INTEGER NOT NULL DEFAULT 0,
      net_salary INTEGER NOT NULL DEFAULT 0,
      present_days INTEGER NOT NULL DEFAULT 0,
      status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (
        status IN ('draft', 'published', 'paid')
      ),
      note TEXT,
      generated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      published_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, period_month)
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS hr_consultations (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      entry_type VARCHAR(24) NOT NULL DEFAULT 'feedback' CHECK (
        entry_type IN ('appointment', 'feedback')
      ),
      mode VARCHAR(30) NOT NULL DEFAULT 'curhat' CHECK (
        mode IN ('curhat', 'administrative', 'workplace_issue', 'career', 'other')
      ),
      is_anonymous BOOLEAN NOT NULL DEFAULT FALSE,
      subject VARCHAR(160) NOT NULL,
      message TEXT NOT NULL,
      preferred_date DATE,
      preferred_time VARCHAR(10),
      meeting_channel VARCHAR(24) CHECK (
        meeting_channel IN ('in_person', 'online_call', 'online_chat') OR meeting_channel IS NULL
      ),
      status VARCHAR(24) NOT NULL DEFAULT 'open' CHECK (
        status IN ('open', 'scheduled', 'in_review', 'resolved', 'closed')
      ),
      hr_response TEXT,
      scheduled_date DATE,
      scheduled_time VARCHAR(10),
      meeting_link_or_room VARCHAR(255),
      handled_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      handled_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS notifications (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category VARCHAR(30) NOT NULL DEFAULT 'general',
      title VARCHAR(180) NOT NULL,
      message TEXT NOT NULL,
      target_tab VARCHAR(30) NOT NULL DEFAULT 'dashboard',
      target_sub_tab VARCHAR(30),
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  const officeName = process.env.OFFICE_NAME || "Kantor Pusat Jakarta";
  const officeLat = Number(process.env.OFFICE_LAT || -6.175392);
  const officeLng = Number(process.env.OFFICE_LNG || 106.827153);
  const officeRadius = Number(process.env.OFFICE_RADIUS_METERS || 250);

  await sql`
    INSERT INTO company_settings (
      id, company_name, office_name, office_lat, office_lng, office_radius_m
    )
    VALUES (
      1, ${officeName}, ${officeName}, ${officeLat}, ${officeLng}, ${officeRadius}
    )
    ON CONFLICT (id) DO UPDATE SET
      company_name = EXCLUDED.company_name,
      office_name = EXCLUDED.office_name,
      office_lat = EXCLUDED.office_lat,
      office_lng = EXCLUDED.office_lng,
      office_radius_m = EXCLUDED.office_radius_m,
      updated_at = NOW()
  `;

  // Clean up old generic tech-company demo users if present so the hospitality org chart is clean
  await sql`
    DELETE FROM users
    WHERE employee_code IN ('EMP-001', 'EMP-002', 'EMP-003')
      AND email IN ('budi@perusahaan.id', 'nadia@perusahaan.id', 'dimas@perusahaan.id')
  `;

  // Ensure exact 16 hospitality users exist (Executive + 4 Departments, excluding Trainee):
  // - Executive: 1 Corporate Owner -> 1 General Manager
  // - Human Resources: 1 HRD Manager (reports to GM), 1 HRD Staff
  // - Front Office: 1 Manager (reports to GM), 1 SPV, 2 Staff (Front Desk Attendant)
  // - Food & Beverage: 1 Manager (reports to GM), 1 SPV, 2 Staff (Waiter)
  // - Housekeeping: 1 Manager (reports to GM), 1 SPV, 2 Staff (Room Attendant)
  const hrdPass = hashPassword("hrd12345");
  const empPass = hashPassword("karyawan123");

  const departmentUsers = [
    // Executive (2)
    {
      code: "OWN-001",
      name: "Haryanto Kusumo",
      email: "owner@perusahaan.id",
      pass: empPass,
      role: "employee",
      dept: "Executive",
      pos: "Corporate Owner",
      quota: 12,
      used: 0,
      base: 25000000,
      allow: 5000000,
      ot: 0,
      late: 0,
      managerCode: null,
    },
    {
      code: "GM-001",
      name: "Rendra Saputra",
      email: "gm@perusahaan.id",
      pass: empPass,
      role: "employee",
      dept: "Executive",
      pos: "General Manager",
      quota: 12,
      used: 1,
      base: 18000000,
      allow: 3000000,
      ot: 75000,
      late: 25000,
      managerCode: "OWN-001",
    },

    // Human Resources (2)
    {
      code: "HRD-001",
      name: "Siti Rahmawati",
      email: "hrd@perusahaan.id",
      pass: hrdPass,
      role: "hrd",
      dept: "Human Resources",
      pos: "HRD Manager",
      quota: 12,
      used: 2,
      base: 10500000,
      allow: 1500000,
      ot: 55000,
      late: 25000,
      managerCode: "GM-001",
    },
    {
      code: "HRD-002",
      name: "Rina Oktaviani",
      email: "hrd.staff@perusahaan.id",
      pass: hrdPass,
      role: "hrd",
      dept: "Human Resources",
      pos: "HRD Staff",
      quota: 12,
      used: 1,
      base: 6000000,
      allow: 750000,
      ot: 40000,
      late: 25000,
      managerCode: "HRD-001",
    },

    // Front Office (1 Manager, 1 SPV, 2 Staff)
    {
      code: "FO-MGR-01",
      name: "Budi Santoso",
      email: "fo.manager@perusahaan.id",
      pass: empPass,
      role: "employee",
      dept: "Front Office",
      pos: "Front Office Manager",
      quota: 12,
      used: 2,
      base: 9500000,
      allow: 1250000,
      ot: 50000,
      late: 25000,
      managerCode: "GM-001",
    },
    {
      code: "FO-SPV-01",
      name: "Rizky Mahendra",
      email: "fo.spv@perusahaan.id",
      pass: empPass,
      role: "employee",
      dept: "Front Office",
      pos: "Front Office Supervisor",
      quota: 12,
      used: 1,
      base: 6800000,
      allow: 850000,
      ot: 42000,
      late: 25000,
      managerCode: "FO-MGR-01",
    },
    {
      code: "FO-STF-01",
      name: "Nadia Kusuma",
      email: "fo.staff1@perusahaan.id",
      pass: empPass,
      role: "employee",
      dept: "Front Office",
      pos: "Front Desk Attendant",
      quota: 12,
      used: 1,
      base: 5200000,
      allow: 600000,
      ot: 35000,
      late: 25000,
      managerCode: "FO-SPV-01",
    },
    {
      code: "FO-STF-02",
      name: "Ayu Lestari",
      email: "fo.staff2@perusahaan.id",
      pass: empPass,
      role: "employee",
      dept: "Front Office",
      pos: "Front Desk Attendant",
      quota: 12,
      used: 0,
      base: 5200000,
      allow: 600000,
      ot: 35000,
      late: 25000,
      managerCode: "FO-SPV-01",
    },

    // Food & Beverage (1 Manager, 1 SPV, 2 Staff)
    {
      code: "FB-MGR-01",
      name: "Hendra Wijaya",
      email: "fb.manager@perusahaan.id",
      pass: empPass,
      role: "employee",
      dept: "Food & Beverage",
      pos: "F&B Manager",
      quota: 12,
      used: 1,
      base: 9500000,
      allow: 1250000,
      ot: 50000,
      late: 25000,
      managerCode: "GM-001",
    },
    {
      code: "FB-SPV-01",
      name: "Dewi Kartika",
      email: "fb.spv@perusahaan.id",
      pass: empPass,
      role: "employee",
      dept: "Food & Beverage",
      pos: "F&B Supervisor",
      quota: 12,
      used: 1,
      base: 6800000,
      allow: 850000,
      ot: 42000,
      late: 25000,
      managerCode: "FB-MGR-01",
    },
    {
      code: "FB-STF-01",
      name: "Dimas Pratama",
      email: "fb.staff1@perusahaan.id",
      pass: empPass,
      role: "employee",
      dept: "Food & Beverage",
      pos: "Waiter",
      quota: 12,
      used: 0,
      base: 5000000,
      allow: 550000,
      ot: 35000,
      late: 25000,
      managerCode: "FB-SPV-01",
    },
    {
      code: "FB-STF-02",
      name: "Putri Maharani",
      email: "fb.staff2@perusahaan.id",
      pass: empPass,
      role: "employee",
      dept: "Food & Beverage",
      pos: "Waiter",
      quota: 12,
      used: 2,
      base: 5000000,
      allow: 550000,
      ot: 35000,
      late: 25000,
      managerCode: "FB-SPV-01",
    },

    // Housekeeping (1 Manager, 1 SPV, 2 Staff)
    {
      code: "HK-MGR-01",
      name: "Agus Setiawan",
      email: "hk.manager@perusahaan.id",
      pass: empPass,
      role: "employee",
      dept: "Housekeeping",
      pos: "Executive Housekeeper",
      quota: 12,
      used: 2,
      base: 9500000,
      allow: 1250000,
      ot: 50000,
      late: 25000,
      managerCode: "GM-001",
    },
    {
      code: "HK-SPV-01",
      name: "Yuni Astuti",
      email: "hk.spv@perusahaan.id",
      pass: empPass,
      role: "employee",
      dept: "Housekeeping",
      pos: "Housekeeping Supervisor",
      quota: 12,
      used: 1,
      base: 6800000,
      allow: 850000,
      ot: 42000,
      late: 25000,
      managerCode: "HK-MGR-01",
    },
    {
      code: "HK-STF-01",
      name: "Fajar Nugroho",
      email: "hk.staff1@perusahaan.id",
      pass: empPass,
      role: "employee",
      dept: "Housekeeping",
      pos: "Room Attendant",
      quota: 12,
      used: 0,
      base: 5000000,
      allow: 550000,
      ot: 35000,
      late: 25000,
      managerCode: "HK-SPV-01",
    },
    {
      code: "HK-STF-02",
      name: "Lina Marlina",
      email: "hk.staff2@perusahaan.id",
      pass: empPass,
      role: "employee",
      dept: "Housekeeping",
      pos: "Room Attendant",
      quota: 12,
      used: 1,
      base: 5000000,
      allow: 550000,
      ot: 35000,
      late: 25000,
      managerCode: "HK-SPV-01",
    },
  ];

  for (const u of departmentUsers) {
    await sql`
      INSERT INTO users (
        employee_code, name, email, password_hash, role, department, position,
        annual_leave_quota, annual_leave_used, base_salary, allowance, overtime_rate_per_hour, late_penalty_per_day
      )
      VALUES (
        ${u.code}, ${u.name}, ${u.email}, ${u.pass}, ${u.role}, ${u.dept}, ${u.pos},
        ${u.quota}, ${u.used}, ${u.base}, ${u.allow}, ${u.ot}, ${u.late}
      )
      ON CONFLICT (employee_code) DO UPDATE SET
        name = EXCLUDED.name,
        department = EXCLUDED.department,
        position = EXCLUDED.position,
        role = EXCLUDED.role,
        is_active = TRUE
    `;
  }

  // Link org hierarchy (Manager -> SPV -> Staff)
  const seededRows = await sql`SELECT id, employee_code FROM users`;
  const idByCode = new Map(seededRows.map((r) => [r.employee_code, r.id]));

  for (const u of departmentUsers) {
    const userId = idByCode.get(u.code);
    const mgrId = u.managerCode ? idByCode.get(u.managerCode) ?? null : null;
    if (userId) {
      await sql`UPDATE users SET manager_id = ${mgrId} WHERE id = ${userId}`;
    }
  }

  await sql`
    UPDATE announcements
    SET
      title = 'Welcome to the Online HR Portal',
      content = 'Daily attendance, leave requests, sick leave, permissions, overtime, attendance corrections, and monthly payslips are now available directly in this portal.'
    WHERE title = 'Selamat Datang di Portal HRD Online'
  `;

  // Ensure demo payrolls (2026-11 Paid & 2026-12 Published) exist for every active employee
  const allUsers = await sql`
    SELECT id, employee_code, base_salary, allowance, overtime_rate_per_hour, late_penalty_per_day
    FROM users
    WHERE is_active = TRUE
  `;
  const hrd = allUsers.find((u) => u.employee_code === "HRD-001") ?? allUsers[0];
  const generatedBy = hrd?.id ?? null;

  const demoPeriods = [
    {
      month: "2026-11",
      status: "paid",
      presentDays: 21,
      otHours: 4,
      bonus: 500000,
      lateCount: 0,
      note: "Transferred via BCA payroll batch (November 2026)",
    },
    {
      month: "2026-12",
      status: "published",
      presentDays: 22,
      otHours: 3.5,
      bonus: 750000,
      lateCount: 1,
      note: "Year-end performance bonus included",
    },
  ];

  for (const u of allUsers) {
    for (const p of demoPeriods) {
      const base = Number(u.base_salary || 5000000);
      const allow = Number(u.allowance || 500000);
      const otPay = Math.round(p.otHours * Number(u.overtime_rate_per_hour || 35000));
      const lateDed = p.lateCount * Number(u.late_penalty_per_day || 25000);
      const bpjsDed = Math.round(base * 0.03);
      const net = Math.max(0, base + allow + otPay + p.bonus - lateDed - bpjsDed);

      await sql`
        INSERT INTO payrolls (
          user_id, period_month, base_salary, allowance, overtime_hours, overtime_pay,
          bonus, late_count, late_deduction, bpjs_deduction, other_deduction,
          net_salary, present_days, status, note, generated_by, published_at
        )
        VALUES (
          ${u.id}, ${p.month}, ${base}, ${allow}, ${p.otHours}, ${otPay},
          ${p.bonus}, ${p.lateCount}, ${lateDed}, ${bpjsDed}, 0,
          ${net}, ${p.presentDays}, ${p.status}, ${p.note}, ${generatedBy}, NOW()
        )
        ON CONFLICT (user_id, period_month) DO NOTHING
      `;
    }
  }
  console.log("16 user (Executive + 4 departemen) & demo payroll berhasil disinkronkan.");

  // Migrate any legacy 'pending' records to the appropriate 2-stage status
  await sql`
    UPDATE hr_requests r
    SET
      status = CASE
        WHEN u.manager_id IS NOT NULL AND m.role <> 'hrd' THEN 'pending_manager'
        ELSE 'pending_hr'
      END,
      manager_status = CASE
        WHEN u.manager_id IS NOT NULL AND m.role <> 'hrd' THEN 'pending'
        ELSE 'skipped'
      END
    FROM users u
    LEFT JOIN users m ON m.id = u.manager_id
    WHERE r.user_id = u.id AND r.status = 'pending'
  `;

  await sql`
    UPDATE attendances a
    SET
      approval_status = CASE
        WHEN u.manager_id IS NOT NULL AND m.role <> 'hrd' THEN 'pending_manager'
        ELSE 'pending_hr'
      END,
      manager_approval_status = CASE
        WHEN u.manager_id IS NOT NULL AND m.role <> 'hrd' THEN 'pending'
        ELSE 'skipped'
      END
    FROM users u
    LEFT JOIN users m ON m.id = u.manager_id
    WHERE a.user_id = u.id AND a.approval_status = 'pending'
  `;

  // Performance indexes for fast filtering & reporting-tree joins
  await sql`CREATE INDEX IF NOT EXISTS idx_users_manager_id ON users(manager_id)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_attendances_user_date ON attendances(user_id, work_date DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_attendances_approval ON attendances(approval_status)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_hr_requests_user_status ON hr_requests(user_id, status)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_hr_requests_status_created ON hr_requests(status, created_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_payrolls_user_month ON payrolls(user_id, period_month DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_payrolls_month ON payrolls(period_month)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_hr_consultations_user ON hr_consultations(user_id, created_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_hr_consultations_status ON hr_consultations(status, created_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read, created_at DESC)`;

  console.log("Inisialisasi & migrasi payroll Neon Postgres selesai!");
}

main().catch((err) => {
  console.error("Gagal menginisialisasi database:", err);
  process.exit(1);
});
