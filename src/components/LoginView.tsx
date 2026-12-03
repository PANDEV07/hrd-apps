"use client";

import { useState } from "react";
import {
  Building2,
  Camera,
  CalendarCheck2,
  Clock3,
  Database,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
  AlertTriangle,
} from "lucide-react";

interface LoginViewProps {
  databaseConfigured: boolean;
  onLoginSuccess: () => void;
}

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
        setError(data.error || "Login gagal. Periksa kembali kredensial Anda.");
        return;
      }
      onLoginSuccess();
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 bg-white rounded-3xl shadow-2xl overflow-hidden border border-white/10">
        {/* Left Brand Panel */}
        <div className="lg:col-span-6 bg-gradient-to-br from-indigo-600 via-indigo-700 to-blue-800 p-8 sm:p-10 text-white flex flex-col justify-between relative overflow-hidden">
          <div className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-white/10 blur-2xl pointer-events-none" />
          <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-sky-400/15 blur-2xl pointer-events-none" />

          <div className="relative z-10">
            <div className="inline-flex items-center gap-2.5 bg-white/15 backdrop-blur-md px-3.5 py-2 rounded-2xl border border-white/20 mb-8">
              <Building2 className="w-5 h-5 text-sky-200" />
              <span className="font-bold tracking-tight text-sm">
                NusantaraHR Portal
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              Sistem Absensi &amp; Layanan HRD Terpadu
            </h1>
            <p className="mt-4 text-indigo-100 text-sm sm:text-base leading-relaxed">
              Kelola kehadiran harian dengan verifikasi GPS &amp; kamera, pengajuan
              cuti tahunan, izin sakit, hingga izin pulang cepat atau datang
              terlambat secara transparan dan real-time.
            </p>
          </div>

          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-10">
            <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-4 border border-white/15">
              <Camera className="w-5 h-5 text-sky-200 mb-2" />
              <p className="font-semibold text-sm">Absensi GPS &amp; Selfie</p>
              <p className="text-xs text-indigo-100/80 mt-0.5">
                Validasi radius kantor &amp; foto kamera langsung
              </p>
            </div>
            <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-4 border border-white/15">
              <CalendarCheck2 className="w-5 h-5 text-emerald-200 mb-2" />
              <p className="font-semibold text-sm">Cuti &amp; Sakit Online</p>
              <p className="text-xs text-indigo-100/80 mt-0.5">
                Kuota cuti otomatis &amp; lampiran surat dokter
              </p>
            </div>
            <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-4 border border-white/15">
              <Clock3 className="w-5 h-5 text-amber-200 mb-2" />
              <p className="font-semibold text-sm">Izin Pulang / Terlambat</p>
              <p className="text-xs text-indigo-100/80 mt-0.5">
                Form izin jam kerja khusus dengan approval HRD
              </p>
            </div>
            <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-4 border border-white/15">
              <ShieldCheck className="w-5 h-5 text-purple-200 mb-2" />
              <p className="font-semibold text-sm">Panel Admin HRD</p>
              <p className="text-xs text-indigo-100/80 mt-0.5">
                Persetujuan cepat, rekap bulanan &amp; ekspor CSV
              </p>
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-slate-900">
              Masuk ke Akun Anda
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Gunakan email perusahaan yang terdaftar di sistem HRD.
            </p>
          </div>

          {!databaseConfigured && (
            <div className="mb-6 rounded-2xl bg-amber-50 border border-amber-200 p-4 text-amber-900">
              <div className="flex items-start gap-3">
                <Database className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <p className="font-bold text-amber-900 mb-1">
                    DATABASE_URL Neon Belum Terdeteksi
                  </p>
                  <p>
                    Tambahkan <code className="bg-amber-100 px-1.5 py-0.5 rounded font-mono">DATABASE_URL</code> Neon Postgres di file{" "}
                    <code className="bg-amber-100 px-1.5 py-0.5 rounded font-mono">.env.local</code> (lokal) atau{" "}
                    <strong>Environment Variables</strong> di dashboard Vercel, lalu muat ulang halaman. Skema tabel &amp; akun demo akan dibuat otomatis.
                  </p>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="mb-5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Email Perusahaan
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@perusahaan.id"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold text-sm shadow-sm transition cursor-pointer"
            >
              {loading ? "Memverifikasi..." : "Masuk Portal HRD"}
            </button>
          </form>

          {/* Quick Demo Accounts */}
          <div className="mt-7 pt-6 border-t border-slate-200">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
              Akses Cepat Akun Demo
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setEmail("budi@perusahaan.id");
                  setPassword("karyawan123");
                  performLogin("budi@perusahaan.id", "karyawan123");
                }}
                className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 text-left transition cursor-pointer"
              >
                <div className="w-9 h-9 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    Karyawan (Budi)
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    budi@perusahaan.id
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setEmail("hrd@perusahaan.id");
                  setPassword("hrd12345");
                  performLogin("hrd@perusahaan.id", "hrd12345");
                }}
                className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 text-left transition cursor-pointer"
              >
                <div className="w-9 h-9 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    Admin HRD (Siti)
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    hrd@perusahaan.id
                  </p>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
