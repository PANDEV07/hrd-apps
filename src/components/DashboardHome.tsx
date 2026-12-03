"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileEdit,
  Megaphone,
  Pin,
  ShieldCheck,
  Stethoscope,
  Timer,
  Users,
} from "lucide-react";
import type {
  AnnouncementRecord,
  AttendanceRecord,
  CompanySettings,
  RequestType,
  UserProfile,
} from "@/lib/types";
import { formatDateID, formatFullDateID, formatTimeWIB } from "@/lib/time";
import {
  AnnouncementCategoryBadge,
  AttendanceStatusBadge,
} from "./StatusBadge";

export type PortalTab = "dashboard" | "attendance" | "leave" | "hrd";

interface DashboardHomeProps {
  user: UserProfile;
  settings: CompanySettings | null;
  todayAttendance: AttendanceRecord | null;
  announcements: AnnouncementRecord[];
  summary: {
    myPendingRequests: number;
    monthAttendance: {
      total_days: number;
      on_time_days: number;
      late_days: number;
    };
    hrd: {
      pendingRequests: number;
      presentToday: number;
      totalEmployees: number;
    } | null;
  };
  onNavigate: (tab: PortalTab, leaveType?: RequestType) => void;
}

export function DashboardHome({
  user,
  settings,
  todayAttendance,
  announcements,
  summary,
  onNavigate,
}: DashboardHomeProps) {
  const [clockText, setClockText] = useState("");

  useEffect(() => {
    const tick = () => {
      const formatted = new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).format(new Date());
      setClockText(formatted.replaceAll(".", ":"));
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  const remainingLeave = Math.max(
    0,
    user.annual_leave_quota - user.annual_leave_used
  );

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-blue-700 p-6 sm:p-8 text-white shadow-sm relative overflow-hidden">
        <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-white/10 blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-200">
              {settings?.company_name || "Portal HRD Perusahaan"} •{" "}
              {formatFullDateID()}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1.5 tracking-tight">
              Halo, {user.name}
            </h1>
            <p className="text-sm text-indigo-100 mt-1">
              {user.position} — {user.department} ({user.employee_code})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-2xl px-5 py-3">
              <p className="text-[11px] text-indigo-100 font-medium">
                Waktu Sekarang (WIB)
              </p>
              <p className="font-mono text-2xl font-extrabold tracking-wider">
                {clockText || "--:--:--"}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate("attendance")}
              className="bg-white text-indigo-700 hover:bg-indigo-50 font-bold text-sm px-5 py-3.5 rounded-2xl shadow-sm inline-flex items-center gap-2 transition cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              {!todayAttendance?.clock_in_at
                ? "Absen Masuk Sekarang"
                : !todayAttendance?.clock_out_at
                  ? "Absen Pulang Sekarang"
                  : "Lihat Absensi Hari Ini"}
            </button>
          </div>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">
              Absensi Hari Ini
            </span>
            <AttendanceStatusBadge
              status={todayAttendance?.clock_in_status}
              type="in"
            />
          </div>
          <div className="flex items-baseline justify-between">
            <div>
              <p className="text-xs text-slate-400">Masuk</p>
              <p className="text-lg font-extrabold text-slate-900">
                {formatTimeWIB(todayAttendance?.clock_in_at)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-400">Pulang</p>
              <p className="text-lg font-extrabold text-slate-900">
                {formatTimeWIB(todayAttendance?.clock_out_at)}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500">
              Kehadiran Bulan Ini
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900">
            {summary.monthAttendance.total_days}{" "}
            <span className="text-xs font-semibold text-slate-400">hari</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Tepat waktu:{" "}
            <strong className="text-emerald-600">
              {summary.monthAttendance.on_time_days}
            </strong>{" "}
            • Terlambat:{" "}
            <strong className="text-amber-600">
              {summary.monthAttendance.late_days}
            </strong>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500">
              Sisa Cuti Tahunan
            </span>
            <Calendar className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900">
            {remainingLeave}{" "}
            <span className="text-xs font-semibold text-slate-400">
              / {user.annual_leave_quota} hari
            </span>
          </p>
          <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-indigo-600 rounded-full"
              style={{
                width: `${Math.min(
                  100,
                  Math.round(
                    (remainingLeave / Math.max(1, user.annual_leave_quota)) *
                      100
                  )
                )}%`,
              }}
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500">
              Pengajuan Menunggu
            </span>
            <ClipboardList className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900">
            {summary.myPendingRequests}{" "}
            <span className="text-xs font-semibold text-slate-400">
              pengajuan
            </span>
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Menunggu tinjauan dari Admin HRD
          </p>
        </div>
      </div>

      {/* Company Announcements Board */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Megaphone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Pengumuman Perusahaan
              </h2>
              <p className="text-[11px] text-slate-500">
                Informasi terbaru dari Manajemen &amp; HRD
              </p>
            </div>
          </div>
          {user.role === "hrd" && (
            <button
              type="button"
              onClick={() => onNavigate("hrd")}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer"
            >
              Kelola Pengumuman →
            </button>
          )}
        </div>

        {announcements.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            Belum ada pengumuman perusahaan saat ini.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {announcements.map((ann) => (
              <div
                key={ann.id}
                className={`p-5 ${
                  ann.is_pinned ? "bg-indigo-50/30" : "bg-white"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <AnnouncementCategoryBadge category={ann.category} />
                  {ann.is_pinned && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                      <Pin className="w-3 h-3" />
                      Disematkan
                    </span>
                  )}
                  <span className="text-[11px] text-slate-400">
                    {formatDateID(ann.created_at)} • {ann.author_name || "HRD"}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  {ann.title}
                </h3>
                <p className="text-xs text-slate-600 mt-1 whitespace-pre-wrap leading-relaxed">
                  {ann.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* HRD Admin Quick Overview Banner */}
      {user.role === "hrd" && summary.hrd && (
        <div className="bg-slate-900 text-white rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-indigo-300" />
            </div>
            <div>
              <h2 className="text-base font-bold">Ringkasan Admin HRD</h2>
              <div className="flex flex-wrap gap-x-5 gap-y-1 mt-1 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-sky-400" />
                  Hadir hari ini:{" "}
                  <strong className="text-white">
                    {summary.hrd.presentToday} / {summary.hrd.totalEmployees}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ClipboardList className="w-3.5 h-3.5 text-amber-400" />
                  Menunggu persetujuan:{" "}
                  <strong className="text-amber-300">
                    {summary.hrd.pendingRequests} pengajuan
                  </strong>
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate("hrd")}
            className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-2 shrink-0 cursor-pointer"
          >
            Buka Panel Admin HRD
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Quick Action Cards */}
      <div>
        <h2 className="text-base font-bold text-slate-900 mb-3.5">
          Layanan Mandiri Karyawan
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigate("attendance")}
            className="group bg-white hover:border-indigo-300 rounded-2xl border border-slate-200/80 shadow-sm p-5 text-left transition cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3 group-hover:scale-105 transition">
              <Camera className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-sm">Absensi Online</h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Clock-in &amp; clock-out dengan deteksi GPS dan foto kamera.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("leave", "cuti")}
            className="group bg-white hover:border-indigo-300 rounded-2xl border border-slate-200/80 shadow-sm p-5 text-left transition cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3 group-hover:scale-105 transition">
              <Calendar className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-sm">Pengajuan Cuti</h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Cuti tahunan, menikah, melahirkan, atau keperluan penting.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("leave", "sakit")}
            className="group bg-white hover:border-indigo-300 rounded-2xl border border-slate-200/80 shadow-sm p-5 text-left transition cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mb-3 group-hover:scale-105 transition">
              <Stethoscope className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-sm">
              Pengajuan Sakit
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Laporkan izin sakit dan unggah surat keterangan dokter.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("leave", "izin_pulang_cepat")}
            className="group bg-white hover:border-indigo-300 rounded-2xl border border-slate-200/80 shadow-sm p-5 text-left transition cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-3 group-hover:scale-105 transition">
              <Clock className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-sm">
              Izin Pulang / Terlambat
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Form resmi untuk izin pulang lebih awal atau datang terlambat.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("leave", "lembur")}
            className="group bg-white hover:border-indigo-300 rounded-2xl border border-slate-200/80 shadow-sm p-5 text-left transition cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center mb-3 group-hover:scale-105 transition">
              <Timer className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-sm">
              Pengajuan Lembur
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Ajukan jadwal lembur dengan perhitungan jam otomatis.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("leave", "koreksi_absensi")}
            className="group bg-white hover:border-indigo-300 rounded-2xl border border-slate-200/80 shadow-sm p-5 text-left transition cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center mb-3 group-hover:scale-105 transition">
              <FileEdit className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-sm">
              Koreksi Absensi
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Perbaiki jam masuk/pulang karena lupa absen atau kendala GPS.
            </p>
          </button>
        </div>
      </div>
    </div>
  );
}
