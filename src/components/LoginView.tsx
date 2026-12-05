"use client";

import { useState } from "react";
import { AlertTriangle, ArrowRight, Database, Lock, Mail } from "lucide-react";

interface LoginViewProps {
  databaseConfigured: boolean;
  onLoginSuccess: () => void;
}

const DEMO_ACCOUNTS = [
  {
    code: "FO-STF-01",
    label: "Nadia Kusuma",
    role: "Front Desk Attendant · Staff",
    email: "fo.staff1@perusahaan.id",
    pw: "karyawan123",
  },
  {
    code: "FO-SPV-01",
    label: "Rizky Pratama",
    role: "Front Office Supervisor · SPV",
    email: "fo.spv@perusahaan.id",
    pw: "karyawan123",
  },
  {
    code: "FO-MGR-01",
    label: "Budi Santoso",
    role: "Front Office Manager · Dept Head",
    email: "fo.manager@perusahaan.id",
    pw: "karyawan123",
  },
  {
    code: "HRD-001",
    label: "Siti Rahmawati",
    role: "HRD Manager · HR Admin",
    email: "hrd@perusahaan.id",
    pw: "hrd12345",
  },
];

const PORTAL_CAPABILITIES = [
  {
    index: "01",
    title: "Attendance Verification",
    detail: "Live WITA clock-in with office radius and camera log",
  },
  {
    index: "02",
    title: "Leave & Religious Holidays",
    detail: "Two-stage Manager to HR approval with yearly holiday calendar",
  },
  {
    index: "03",
    title: "Monthly Payroll & Payslips",
    detail: "Itemized earnings, overtime calculation, and printable PDF",
  },
  {
    index: "04",
    title: "SOP, Regulations & HR Care",
    detail: "Company handbook library and confidential two-way HR chat",
  },
];

export function LoginView({
  databaseConfigured,
  onLoginSuccess,
}: LoginViewProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await performLogin(email, password);
  }

  async function performLogin(loginEmail: string, loginPassword: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed. Please check your credentials.");
        return;
      }
      onLoginSuccess();
    } catch {
      setError("Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50">
      {/* Left Architectural Brand Column */}
      <aside className="lg:col-span-5 bg-[#132622] text-[#f4f1ea] px-7 py-9 sm:px-12 sm:py-12 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#213a34]">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-md bg-[#f4f1ea] text-[#132622] font-display text-lg font-semibold flex items-center justify-center shrink-0">
              N
            </div>
            <div className="leading-tight">
              <p className="text-sm font-semibold tracking-tight text-[#f4f1ea]">
                NusantaraHR
              </p>
              <p className="text-[11px] text-[#a7bcb6]">
                WannaStay Hospitality Group
              </p>
            </div>
          </div>

          <div className="mt-10 lg:mt-14 max-w-md">
            <h1 className="font-display text-3xl sm:text-[38px] font-medium leading-[1.14] text-[#faf8f3]">
              People operations for WannaStay properties.
            </h1>
            <p className="mt-4 text-sm text-[#b9cbc5] leading-relaxed max-w-[46ch]">
              One internal workspace for daily shift attendance, leave &amp;
              religious holiday requests, monthly payslips, and company
              regulations.
            </p>
          </div>
        </div>

        <div className="mt-10 lg:mt-12">
          <div className="divide-y divide-white/10 border-t border-b border-white/10">
            {PORTAL_CAPABILITIES.map((item) => (
              <div
                key={item.index}
                className="py-3.5 flex items-baseline gap-4"
              >
                <span className="font-mono text-[11px] text-[#c7a76c] tabular-nums shrink-0">
                  {item.index}
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#f4f1ea]">
                    {item.title}
                  </p>
                  <p className="text-xs text-[#9cb4ad] mt-0.5 leading-snug">
                    {item.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <p className="mt-6 text-[11px] text-[#839e96] font-mono tabular-nums">
            Internal Portal · Central Indonesia Time (WITA, UTC+8)
          </p>
        </div>
      </aside>

      {/* Right Authentication Workspace */}
      <main className="lg:col-span-7 flex items-center justify-center px-6 py-10 sm:px-12">
        <div className="w-full max-w-[430px]">
          <div className="mb-7">
            <h2 className="font-display text-3xl font-medium text-slate-900">
              Sign in
            </h2>
            <p className="text-sm text-slate-500 mt-1.5">
              Enter your company email and password to open your staff record.
            </p>
          </div>

          {!databaseConfigured && (
            <div className="mb-6 rounded-lg bg-amber-50 border border-amber-200 p-4 text-amber-900">
              <div className="flex items-start gap-3">
                <Database className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <p className="font-semibold text-amber-900 mb-1">
                    DATABASE_URL not configured
                  </p>
                  <p>
                    Add your Neon Postgres{" "}
                    <code className="bg-amber-100 px-1 py-0.5 rounded font-mono">
                      DATABASE_URL
                    </code>{" "}
                    in{" "}
                    <code className="bg-amber-100 px-1 py-0.5 rounded font-mono">
                      .env.local
                    </code>{" "}
                    or Vercel Environment Variables, then reload.
                  </p>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="mb-5 rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-xl border border-slate-200 p-6 space-y-4"
          >
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Work Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@perusahaan.id"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-indigo-600 transition"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-indigo-600 transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold text-sm transition cursor-pointer inline-flex items-center justify-center gap-2"
            >
              {loading ? "Signing in..." : "Sign in"}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          {/* Compact Role Directory for Quick Evaluation */}
          <div className="mt-7">
            <div className="flex items-center justify-between mb-2.5">
              <p className="text-xs font-semibold text-slate-600">
                Demo Directory
              </p>
              <span className="text-[11px] text-slate-400">
                Click any role to enter
              </span>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.code}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.pw);
                    performLogin(acc.email, acc.pw);
                  }}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition cursor-pointer group disabled:opacity-60"
                >
                  <div className="min-w-0 flex items-center gap-3">
                    <span className="font-mono text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0 tabular-nums">
                      {acc.code}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {acc.label}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {acc.role}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-indigo-600 transition shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
