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
      priority VARCHAR(20) NOT NULL DEFAULT 'normal' CHECK (
        priority IN ('critical', 'warning', 'normal')
      ),
      is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    ALTER TABLE announcements
    ADD COLUMN IF NOT EXISTS priority VARCHAR(20) NOT NULL DEFAULT 'normal'
  `;
  await sql`ALTER TABLE announcements DROP CONSTRAINT IF EXISTS announcements_priority_check`;
  await sql`
    ALTER TABLE announcements
    ADD CONSTRAINT announcements_priority_check CHECK (
      priority IN ('critical', 'warning', 'normal')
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

  await sql`
    CREATE TABLE IF NOT EXISTS company_documents (
      id SERIAL PRIMARY KEY,
      doc_code VARCHAR(32) UNIQUE NOT NULL,
      doc_type VARCHAR(20) NOT NULL CHECK (doc_type IN ('SOP', 'PP')),
      department VARCHAR(80) NOT NULL DEFAULT 'All Departments',
      title VARCHAR(180) NOT NULL,
      summary TEXT NOT NULL,
      content TEXT NOT NULL,
      version VARCHAR(20) NOT NULL DEFAULT 'v1.0',
      effective_date DATE NOT NULL DEFAULT CURRENT_DATE,
      is_published BOOLEAN NOT NULL DEFAULT TRUE,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`ALTER TABLE company_documents ADD COLUMN IF NOT EXISTS attachment_name VARCHAR(255)`;
  await sql`ALTER TABLE company_documents ADD COLUMN IF NOT EXISTS attachment_data TEXT`;

  await sql`
    CREATE TABLE IF NOT EXISTS hr_consultation_messages (
      id SERIAL PRIMARY KEY,
      consultation_id INTEGER NOT NULL REFERENCES hr_consultations(id) ON DELETE CASCADE,
      sender_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      sender_role VARCHAR(20) NOT NULL CHECK (sender_role IN ('employee', 'hrd')),
      message TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS public_holidays (
      id SERIAL PRIMARY KEY,
      holiday_date DATE NOT NULL,
      year INTEGER NOT NULL,
      name VARCHAR(160) NOT NULL,
      religion VARCHAR(40) NOT NULL DEFAULT 'National',
      is_religious BOOLEAN NOT NULL DEFAULT TRUE,
      note TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (holiday_date, name)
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
  await sql`CREATE INDEX IF NOT EXISTS idx_company_docs_type_dept ON company_documents(doc_type, department, is_published)`;

  // Seed comprehensive Company Regulations (PP) & Department SOPs
  const seedDocs = [
    {
      code: "PP-HR-001",
      type: "PP",
      department: "All Departments",
      title: "Working Hours, Online Attendance & Workplace Discipline",
      summary:
        "Official Company Regulation (PP) governing standard WITA shift hours, GPS & live selfie attendance rules, lateness grace period, dress code, and 2-stage approval workflow.",
      version: "v2.0",
      effectiveDate: "2026-01-01",
      content: `1. PURPOSE & SCOPE
This Company Regulation (Peraturan Perusahaan / PP) applies to all active employees across Executive, Human Resources, Front Office, Food & Beverage, and Housekeeping departments.

2. STANDARD WORKING HOURS (WITA — UTC+8)
- Standard office shift: 08:00 – 17:00 WITA (including a 60-minute rest break).
- Operational shift departments (Front Office, F&B, Housekeeping) follow the weekly roster approved by the Department Manager.
- Late arrival grace period: 15 minutes from scheduled start time. Arrivals past the grace period are automatically flagged as Late.

3. ONLINE ATTENDANCE (GPS & SELFIE VERIFICATION)
- Every employee must record Clock-In upon arrival and Clock-Out upon completing their shift using the Online Attendance portal.
- WFO attendance requires GPS location capture within the designated property geofence radius along with a clear live camera photo.
- WFH or Field Duty must be coordinated in advance with the direct Supervisor/Manager.
- Missed punches must be submitted within 24 hours via Requests -> Attendance Correction.

4. 2-STAGE APPROVAL POLICY
All attendance verifications, leave, sick, overtime, and correction requests follow a mandatory 2-stage approval chain:
- Step 1: Review & approval by Direct Supervisor (SPV) or Department Manager.
- Step 2: Final review & approval by HR Admin.

5. GROOMING & WORKPLACE DISCIPLINE
- Employees must wear clean, neat uniforms or smart business attire appropriate to their department.
- Repeated unexcused absences or falsification of GPS/selfie attendance will result in progressive disciplinary action (Verbal Warning -> Written Warning SP-1 -> SP-2 -> SP-3).`,
    },
    {
      code: "PP-HR-002",
      type: "PP",
      department: "All Departments",
      title: "Leave Entitlement, Sick Leave, Overtime & Payroll Policy",
      summary:
        "Official Company Regulation (PP) detailing annual leave quota, special paid leave, medical certificate requirements, overtime compensation, BPJS, and monthly payslip release.",
      version: "v2.0",
      effectiveDate: "2026-01-01",
      content: `1. ANNUAL LEAVE ENTITLEMENT
- Every full-time employee is entitled to 12 working days of paid Annual Leave per calendar year.
- Annual Leave requests must be submitted at least 3 working days in advance through the HR Portal and require 2-stage approval (Supervisor/Manager -> HR Admin).
- Annual Leave balance is only deducted once Step 2 HR Admin final approval is granted.

2. SPECIAL PAID LEAVE (NON-DEDUCTIBLE)
- Marriage of Employee: 3 working days.
- Maternity Leave: 3 months (per Indonesian labor regulations).
- Bereavement (immediate family): 2 working days.
- Special paid leave does not deduct from the Annual Leave quota.

3. SICK LEAVE
- Employees unable to work due to illness must notify their Supervisor before shift start and submit a Sick Leave request in the portal.
- Absences exceeding 1 consecutive day require a valid doctor's medical certificate (upload photo/PDF up to 10 MB in the Requests menu).

4. OVERTIME POLICY
- Overtime must be requested and approved based on operational need via Requests -> Overtime Request.
- Approved overtime hours are automatically multiplied by the employee's hourly overtime rate and included in monthly payroll.

5. PAYROLL & DIGITAL PAYSLIPS
- Salaries are processed monthly covering Base Salary, Fixed Allowance, Approved Overtime Pay, and Bonus, minus applicable BPJS (3%) and late deductions.
- Once published or marked Paid by HR, official payslips can be viewed or downloaded directly as PDF from the Payslips menu.`,
    },
    {
      code: "PP-HR-003",
      type: "PP",
      department: "All Departments",
      title: "Code of Ethics, Confidentiality & Safe Workplace (HR Care)",
      summary:
        "Company Regulation (PP) covering ethical conduct, guest & company data privacy, anti-harassment policy, and confidential HR Care / Anonymous Safe Talk reporting.",
      version: "v1.5",
      effectiveDate: "2026-01-01",
      content: `1. PROFESSIONAL CONDUCT & RESPECT
- WannaStay is committed to a safe, respectful, and inclusive work environment free from discrimination, bullying, or harassment of any kind.
- Employees must treat guests, colleagues, supervisors, and partners with courtesy, integrity, and fairness.

2. GUEST PRIVACY & COMPANY CONFIDENTIALITY
- Guest personal details, room numbers, billing records, and internal company financial/HR data are strictly confidential.
- Sharing guest photos, private records, or internal operational documents on personal social media is strictly prohibited.

3. OPEN COMMUNICATION & HR CARE SAFE SPACE
- Employees experiencing burnout, workplace conflict, administrative confusion, or personal concerns are encouraged to use the HR Care menu in the portal.
- Employees may book a 1-on-1 HR Consultation Appointment (In-Person, Online Call, or Private Chat) or submit Safe Talk & Feedback.
- Anonymous Mode: Employees can submit feedback or concerns anonymously. The system hides the sender's name, ID, and department from HR while allowing HR to deliver private responses back to the employee's portal.

4. NON-RETALIATION GUARANTEE
- Good-faith reports raised through HR Care are strictly protected against retaliation.`,
    },
    {
      code: "SOP-FO-001",
      type: "SOP",
      department: "Front Office",
      title: "Front Desk Guest Check-In, Check-Out & Shift Handover SOP",
      summary:
        "Standard Operating Procedure for Front Desk Attendants and Front Office Supervisors covering warm welcome, registration verification, keycard security, billing, and shift logbook.",
      version: "v1.2",
      effectiveDate: "2026-02-01",
      content: `1. OBJECTIVE
Ensure every guest arriving at or departing from WannaStay receives a warm, fast, accurate, and memorable Front Office experience.

2. PRE-SHIFT PREPARATION (15 MINUTES BEFORE SHIFT)
- Check uniform, name badge, and personal grooming standards.
- Review daily arrivals, VIP list, room readiness status with Housekeeping, and pending notes from the previous shift logbook.
- Verify cash float, EDC terminal paper, and blank keycard stock.

3. GUEST CHECK-IN PROCEDURE (TARGET < 5 MINUTES)
- Step 1 (3-Meter Rule): Make eye contact, smile warmly, and greet the guest within 3 meters ("Good morning/afternoon, welcome to WannaStay").
- Step 2 (Verification): Confirm reservation name, room type, length of stay, and verify government-issued ID/passport.
- Step 3 (Payment & Deposit): Confirm pre-payment or collect required room payment and incidental deposit; issue official receipt.
- Step 4 (Keycard & Orientation): Encode keycards, state room number discreetly (never announce aloud), explain Wi-Fi, breakfast hours (06:30–10:00 WITA), and facilities.

4. GUEST CHECK-OUT PROCEDURE
- Greet guest warmly and ask about their stay experience.
- Coordinate with Housekeeping for mini-bar/room check if applicable.
- Review itemized folio with the guest, settle balance/refund deposit, and issue invoice.
- Assist with luggage/transport and invite the guest to leave a review.

5. SHIFT HANDOVER
- Record all unresolved guest requests, late check-outs, and cash/EDC reconciliation in the Front Office Logbook and sign off with the Front Office Supervisor.`,
    },
    {
      code: "SOP-FB-001",
      type: "SOP",
      department: "Food & Beverage",
      title: "Restaurant Table Service, Food Hygiene & Complaint Handling SOP",
      summary:
        "Standard Operating Procedure for Waiters and F&B Supervisors covering mise en place, sequence of service, allergen safety, hygiene, and the L.A.S.T. guest recovery method.",
      version: "v1.3",
      effectiveDate: "2026-02-01",
      content: `1. OBJECTIVE
Deliver consistent, hygienic, and attentive dining service across breakfast, lunch, dinner, and room service operations.

2. PRE-SERVICE MISE EN PLACE
- Sanitize all dining tables, chairs, menus, and condiment caddies before service opens.
- Polish cutlery and glassware free of water spots; verify table setup alignment.
- Attend daily F&B briefing with the F&B Supervisor to review daily specials, out-of-stock items, and VIP dietary notes.

3. SEQUENCE OF SERVICE
- Greeting & Seating: Welcome guests within 1 minute of arrival, escort to a clean table, and present menus open from the right.
- Order Taking: Ask proactively about allergies or dietary restrictions; repeat the full order back to confirm accuracy before entering into POS.
- Serving Standards: Serve beverages and plated food from the guest's right side; serve ladies and children first.
- Quality Check-Back: Check back within 3 minutes of serving main courses to confirm satisfaction.
- Clearing & Billing: Clear used plates cleanly from the right; present the bill promptly in a clean folder upon request.

4. FOOD SAFETY & HYGIENE
- Wash hands thoroughly before shift, after handling cash/waste, and after restroom breaks.
- Never touch rims of glasses or eating surfaces of cutlery.

5. GUEST COMPLAINT RECOVERY (L.A.S.T. METHOD)
- Listen without interrupting, Apologize sincerely, Solve immediately (replace dish/escalate to F&B Supervisor), and Thank the guest for their feedback.`,
    },
    {
      code: "SOP-HK-001",
      type: "SOP",
      department: "Housekeeping",
      title: "Guest Room Turnover, Sanitization & Lost-and-Found SOP",
      summary:
        "Standard Operating Procedure for Room Attendants and Housekeeping Supervisors covering room entry protocol, bed making, bathroom sanitization, inspection, and Lost & Found.",
      version: "v1.4",
      effectiveDate: "2026-02-01",
      content: `1. OBJECTIVE
Maintain spotless, hygienic, odor-free guest rooms that meet WannaStay quality standards on every turnover and stay-over service.

2. ROOM ENTRY PROTOCOL
- Always check for a "Do Not Disturb" (DND) sign before knocking. Never knock on DND rooms; report DND past 14:00 WITA to the Housekeeping Supervisor.
- Knock firmly 3 times while announcing clearly: "Housekeeping!". Wait 10 seconds, repeat once, then open slowly while announcing again.
- Prop the door open with the housekeeping trolley placed neatly across the entrance during cleaning.

3. STANDARD ROOM CLEANING SEQUENCE (TARGET 25–30 MINS / CHECK-OUT ROOM)
- Step 1: Open curtains/windows for ventilation; turn off AC; strip soiled linens and towels into trolley hamper; empty all trash bins.
- Step 2: Make bed tightly with crisp hospital corners using fresh, stain-free linens and fluffed pillows.
- Step 3: Clean & sanitize bathroom thoroughly (mirror, sink, vanity, toilet, shower glass, floor) using color-coded cloths; replenish fresh towels and bath amenities.
- Step 4: Dust all surfaces clockwise from top to bottom (headboard, desk, TV, lamps, wardrobe), sanitize high-touch points (switches, remotes, handles).
- Step 5: Vacuum/mop floor starting from farthest corner toward the door; spray subtle room freshener and perform final visual check.

4. SUPERVISOR INSPECTION & ROOM STATUS UPDATE
- Notify Housekeeping Supervisor once room is ready for inspection; only mark "Vacant Clean Inspected (VCI)" after supervisor sign-off.

5. LOST & FOUND PROCEDURE
- Any guest item found in a check-out room must be bagged immediately, tagged with room number, date/time WITA, and finder's name, logged with the Housekeeping Supervisor, and handed over to Front Office within 1 hour.`,
    },
    {
      code: "SOP-HR-001",
      type: "SOP",
      department: "Human Resources",
      title: "2-Stage Approval, Payroll Processing & HR Care Handling SOP",
      summary:
        "Standard Operating Procedure for HRD Manager and HRD Staff covering Step 2 request/attendance finalization, monthly payroll generation, and confidential HR Care SLA.",
      version: "v1.1",
      effectiveDate: "2026-03-01",
      content: `1. OBJECTIVE
Standardize daily HR administration, timely payroll execution, and empathetic, confidential handling of employee consultations.

2. DAILY STEP 2 APPROVALS (SLA: MAX 1 WORKING DAY)
- Monitor the HR Admin -> Approvals & Attendance tabs daily for items already approved at Step 1 by Supervisors/Managers (status: Awaiting HR 1/2).
- Verify supporting documents (doctor's notes, overtime details, GPS/selfie proof) before clicking Final Approve (2/2) or Reject with a clear note.

3. MONTHLY PAYROLL CYCLE
- Cut-off date: 25th of each month at 17:00 WITA.
- Step 1: Ensure all pending Attendance Corrections and Overtime Requests for the period are finalized.
- Step 2: Open HR Admin -> Payroll, select the period month, and run Auto-Generate to calculate base salary, allowances, overtime, late deductions, and BPJS.
- Step 3: Review anomalies with General Manager, then click Publish All so employees can view/download PDF payslips.
- Step 4: Mark payroll records as Paid once bank transfer completes.

4. HR CARE & ANONYMOUS FEEDBACK SLA
- Check HR Admin -> HR Care daily.
- Acknowledge and schedule HR Consultation Appointments within 24 hours by confirming date, WITA time, and meeting room/online link.
- Respond thoughtfully and constructively to all Safe Talk & Anonymous submissions; respect employee confidentiality at all times.`,
    },
    {
      code: "SOP-OPS-001",
      type: "SOP",
      department: "All Departments",
      title: "Emergency Response, Fire Safety & Evacuation Procedure",
      summary:
        "Property-wide safety SOP covering fire alarm response, guest evacuation assistance, assembly point roll call, and incident reporting.",
      version: "v1.0",
      effectiveDate: "2026-01-15",
      content: `1. OBJECTIVE
Protect the lives and safety of all guests and staff during fire, earthquake, medical emergencies, or severe weather events.

2. IMMEDIATE ACTIONS UPON FIRE OR ALARM (R.A.C.E. PROTOCOL)
- Rescue: Assist guests or colleagues in immediate danger without risking your own life.
- Alarm: Activate the nearest manual fire call point and alert Front Office / General Manager immediately.
- Contain: Close doors behind you to slow smoke and fire spread.
- Evacuate / Extinguish: Only use an APAR extinguisher if the fire is small and safe; otherwise evacuate immediately via marked emergency stairs (NEVER use elevators).

3. DEPARTMENT ROLES DURING EVACUATION
- Front Office: Grab the emergency guest-in-house list and master keycard; coordinate emergency services (112 / Fire Dept).
- Housekeeping & F&B: Sweep guest corridors, dining areas, and restrooms calmly, guiding everyone to the designated Assembly Point.
- Department Managers & HRD: Conduct staff and guest headcount at the Assembly Point and report immediately to the General Manager.

4. POST-INCIDENT REPORTING
- Do not re-enter the building until cleared by authorized fire/safety officials and the General Manager.
- HRD logs a formal incident report within 24 hours.`,
    },
  ];

  const hrdAuthorRows = await sql`SELECT id FROM users WHERE employee_code = 'HRD-001' LIMIT 1`;
  const docAuthorId = hrdAuthorRows[0]?.id ?? null;

  for (const doc of seedDocs) {
    await sql`
      INSERT INTO company_documents (
        doc_code, doc_type, department, title, summary, content, version, effective_date, is_published, created_by
      )
      VALUES (
        ${doc.code}, ${doc.type}, ${doc.department}, ${doc.title}, ${doc.summary},
        ${doc.content}, ${doc.version}, ${doc.effectiveDate}::date, TRUE, ${docAuthorId}
      )
      ON CONFLICT (doc_code) DO NOTHING
    `;
  }
  console.log("8 dokumen SOP & Peraturan Perusahaan (PP) berhasil disinkronkan.");

  await sql`CREATE INDEX IF NOT EXISTS idx_consultation_messages_cid ON hr_consultation_messages(consultation_id, created_at ASC)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_public_holidays_year ON public_holidays(year, holiday_date ASC)`;

  // Seed yearly changing National & Religious Public Holidays (2025 - 2028)
  const seedHolidays = [
    // 2025
    { date: "2025-01-01", name: "New Year's Day", religion: "National", rel: false },
    { date: "2025-01-27", name: "Isra Mi'raj of Prophet Muhammad", religion: "Islam", rel: true },
    { date: "2025-01-29", name: "Chinese New Year (Imlek 2576)", religion: "Confucian", rel: true },
    { date: "2025-03-29", name: "Hari Raya Nyepi (Saka 1947)", religion: "Hindu", rel: true },
    { date: "2025-03-31", name: "Eid al-Fitr (Idul Fitri 1446 H — Day 1)", religion: "Islam", rel: true },
    { date: "2025-04-01", name: "Eid al-Fitr (Idul Fitri 1446 H — Day 2)", religion: "Islam", rel: true },
    { date: "2025-04-18", name: "Good Friday", religion: "Christian", rel: true },
    { date: "2025-05-01", name: "International Labor Day", religion: "National", rel: false },
    { date: "2025-05-12", name: "Vesak Day (Waisak 2569)", religion: "Buddhist", rel: true },
    { date: "2025-05-29", name: "Ascension of Jesus Christ", religion: "Christian", rel: true },
    { date: "2025-06-01", name: "Pancasila Day", religion: "National", rel: false },
    { date: "2025-06-06", name: "Eid al-Adha (Idul Adha 1446 H)", religion: "Islam", rel: true },
    { date: "2025-06-27", name: "Islamic New Year (1447 H)", religion: "Islam", rel: true },
    { date: "2025-08-17", name: "Indonesian Independence Day", religion: "National", rel: false },
    { date: "2025-09-05", name: "Prophet Muhammad's Birthday (Maulid Nabi)", religion: "Islam", rel: true },
    { date: "2025-12-25", name: "Christmas Day", religion: "Christian", rel: true },

    // 2026
    { date: "2026-01-01", name: "New Year's Day", religion: "National", rel: false },
    { date: "2026-01-16", name: "Isra Mi'raj of Prophet Muhammad", religion: "Islam", rel: true },
    { date: "2026-02-17", name: "Chinese New Year (Imlek 2577)", religion: "Confucian", rel: true },
    { date: "2026-03-19", name: "Hari Raya Nyepi (Saka 1948)", religion: "Hindu", rel: true },
    { date: "2026-03-20", name: "Eid al-Fitr (Idul Fitri 1447 H — Day 1)", religion: "Islam", rel: true },
    { date: "2026-03-21", name: "Eid al-Fitr (Idul Fitri 1447 H — Day 2)", religion: "Islam", rel: true },
    { date: "2026-04-03", name: "Good Friday", religion: "Christian", rel: true },
    { date: "2026-05-01", name: "International Labor Day", religion: "National", rel: false },
    { date: "2026-05-14", name: "Ascension of Jesus Christ", religion: "Christian", rel: true },
    { date: "2026-05-27", name: "Eid al-Adha (Idul Adha 1447 H)", religion: "Islam", rel: true },
    { date: "2026-05-31", name: "Vesak Day (Waisak 2570)", religion: "Buddhist", rel: true },
    { date: "2026-06-01", name: "Pancasila Day", religion: "National", rel: false },
    { date: "2026-06-16", name: "Islamic New Year (1448 H)", religion: "Islam", rel: true },
    { date: "2026-06-17", name: "Hari Raya Galungan", religion: "Hindu", rel: true },
    { date: "2026-06-27", name: "Hari Raya Kuningan", religion: "Hindu", rel: true },
    { date: "2026-08-17", name: "Indonesian Independence Day", religion: "National", rel: false },
    { date: "2026-08-25", name: "Prophet Muhammad's Birthday (Maulid Nabi)", religion: "Islam", rel: true },
    { date: "2026-12-25", name: "Christmas Day", religion: "Christian", rel: true },

    // 2027
    { date: "2027-01-01", name: "New Year's Day", religion: "National", rel: false },
    { date: "2027-01-05", name: "Isra Mi'raj of Prophet Muhammad", religion: "Islam", rel: true },
    { date: "2027-02-06", name: "Chinese New Year (Imlek 2578)", religion: "Confucian", rel: true },
    { date: "2027-03-09", name: "Hari Raya Nyepi (Saka 1949)", religion: "Hindu", rel: true },
    { date: "2027-03-10", name: "Eid al-Fitr (Idul Fitri 1448 H — Day 1)", religion: "Islam", rel: true },
    { date: "2027-03-11", name: "Eid al-Fitr (Idul Fitri 1448 H — Day 2)", religion: "Islam", rel: true },
    { date: "2027-03-26", name: "Good Friday", religion: "Christian", rel: true },
    { date: "2027-05-01", name: "International Labor Day", religion: "National", rel: false },
    { date: "2027-05-06", name: "Ascension of Jesus Christ", religion: "Christian", rel: true },
    { date: "2027-05-17", name: "Eid al-Adha (Idul Adha 1448 H)", religion: "Islam", rel: true },
    { date: "2027-05-20", name: "Vesak Day (Waisak 2571)", religion: "Buddhist", rel: true },
    { date: "2027-06-01", name: "Pancasila Day", religion: "National", rel: false },
    { date: "2027-06-06", name: "Islamic New Year (1449 H)", religion: "Islam", rel: true },
    { date: "2027-08-15", name: "Prophet Muhammad's Birthday (Maulid Nabi)", religion: "Islam", rel: true },
    { date: "2027-08-17", name: "Indonesian Independence Day", religion: "National", rel: false },
    { date: "2027-12-25", name: "Christmas Day", religion: "Christian", rel: true },
    { date: "2027-12-26", name: "Isra Mi'raj of Prophet Muhammad (1449 H)", religion: "Islam", rel: true },

    // 2028
    { date: "2028-01-01", name: "New Year's Day", religion: "National", rel: false },
    { date: "2028-01-26", name: "Chinese New Year (Imlek 2579)", religion: "Confucian", rel: true },
    { date: "2028-02-26", name: "Eid al-Fitr (Idul Fitri 1449 H — Day 1)", religion: "Islam", rel: true },
    { date: "2028-02-27", name: "Eid al-Fitr (Idul Fitri 1449 H — Day 2)", religion: "Islam", rel: true },
    { date: "2028-03-26", name: "Hari Raya Nyepi (Saka 1950)", religion: "Hindu", rel: true },
    { date: "2028-04-14", name: "Good Friday", religion: "Christian", rel: true },
    { date: "2028-05-01", name: "International Labor Day", religion: "National", rel: false },
    { date: "2028-05-05", name: "Eid al-Adha (Idul Adha 1449 H)", religion: "Islam", rel: true },
    { date: "2028-05-09", name: "Vesak Day (Waisak 2572)", religion: "Buddhist", rel: true },
    { date: "2028-05-25", name: "Ascension of Jesus Christ", religion: "Christian", rel: true },
    { date: "2028-05-25", name: "Islamic New Year (1450 H)", religion: "Islam", rel: true },
    { date: "2028-06-01", name: "Pancasila Day", religion: "National", rel: false },
    { date: "2028-08-03", name: "Prophet Muhammad's Birthday (Maulid Nabi)", religion: "Islam", rel: true },
    { date: "2028-08-17", name: "Indonesian Independence Day", religion: "National", rel: false },
    { date: "2028-12-25", name: "Christmas Day", religion: "Christian", rel: true },
  ];

  for (const h of seedHolidays) {
    const year = Number(h.date.slice(0, 4));
    await sql`
      INSERT INTO public_holidays (holiday_date, year, name, religion, is_religious)
      VALUES (${h.date}::date, ${year}, ${h.name}, ${h.religion}, ${h.rel})
      ON CONFLICT (holiday_date, name) DO NOTHING
    `;
  }
  console.log("Kalender Public & Religious Holidays (2025-2028) berhasil disinkronkan.");

  console.log("Inisialisasi & migrasi payroll Neon Postgres selesai!");
}

main().catch((err) => {
  console.error("Gagal menginisialisasi database:", err);
  process.exit(1);
});
