"use client";

import { useState } from "react";
import {
  ArrowRight,
  Banknote,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  Eye,
  FileEdit,
  HeartHandshake,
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
  PayrollRecord,
  RequestType,
  UserProfile,
} from "@/lib/types";
import { formatMonthLabelID, formatRupiah } from "@/lib/types";
import { formatDateID, formatFullDateID, formatTimeWIB } from "@/lib/time";
import { downloadPayslipPdf } from "@/lib/payslipPdf";
import {
  AnnouncementCategoryBadge,
  AttendanceStatusBadge,
  PayrollStatusBadge,
} from "./StatusBadge";
import { PayslipModal } from "./PayslipModal";
import { WibClock } from "./WibClock";

export type PortalTab =
  | "dashboard"
  | "attendance"
  | "leave"
  | "payslip"
  | "policies"
  | "care"
  | "org"
  | "hrd";

interface DashboardHomeProps {
  user: UserProfile;
  settings: CompanySettings | null;
  todayAttendance: AttendanceRecord | null;
  announcements: AnnouncementRecord[];
  latestPayslip: PayrollRecord | null;
  summary: {
    myPendingRequests: number;
    monthAttendance: {
      total_days: number;
      on_time_days: number;
      late_days: number;
    };
    team?: {
      directReportsCount: number;
      pendingRequests: number;
      pendingAttendances: number;
    };
    hrd: {
      pendingRequests: number;
      pendingAttendances?: number;
      openConsultations?: number;
      presentToday: number;
      totalEmployees: number;
    } | null;
  };
  onNavigate: (
    tab: PortalTab,
    leaveType?: RequestType,
    orgSubTab?: "org" | "requests" | "attendance"
  ) => void;
}

export function DashboardHome({
  user,
  settings,
  todayAttendance,
  announcements,
  latestPayslip,
  summary,
  onNavigate,
}: DashboardHomeProps) {
  const [viewPayslip, setViewPayslip] = useState<PayrollRecord | null>(null);

  const remainingLeave = Math.max(
    0,
    user.annual_leave_quota - user.annual_leave_used
  );

  const quickActions: Array<{
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
  }> = [
    {
      title: "Attendance",
      subtitle: "GPS & camera clock-in",
      icon: Camera,
      onClick: () => onNavigate("attendance"),
    },
    {
      title: "Leave & Holidays",
      subtitle: "Annual & religious leave",
      icon: Calendar,
      onClick: () => onNavigate("leave", "cuti"),
    },
    {
      title: "Sick Leave",
      subtitle: "Report illness & note",
      icon: Stethoscope,
      onClick: () => onNavigate("leave", "sakit"),
    },
    {
      title: "Schedule Permit",
      subtitle: "Early leave or late arrival",
      icon: Clock,
      onClick: () => onNavigate("leave", "izin_pulang_cepat"),
    },
    {
      title: "Overtime",
      subtitle: "Log extra shift hours",
      icon: Timer,
      onClick: () => onNavigate("leave", "lembur"),
    },
    {
      title: "Correction",
      subtitle: "Fix missed clock punch",
      icon: FileEdit,
      onClick: () => onNavigate("leave", "koreksi_absensi"),
    },
    {
      title: "Payslips",
      subtitle: "Salary & PDF print",
      icon: Banknote,
      onClick: () => onNavigate("payslip"),
    },
    {
      title: "HR Care",
      subtitle: "Direct chat & safe talk",
      icon: HeartHandshake,
      onClick: () => onNavigate("care"),
    },
    {
      title: "SOP & PP",
      subtitle: "Handbook & company rules",
      icon: BookOpen,
      onClick: () => onNavigate("policies"),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Editorial Staff Masthead (Matte Paper + Hairline Rules — zero AI gradient/blur) */}
      <section className="bg-white rounded-xl border border-slate-200 px-5 py-5 sm:px-6 sm:py-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">
              {settings?.company_name || "WannaStay"} · {formatFullDateID()}
            </p>
            <h1 className="font-display text-2xl sm:text-[30px] font-medium text-slate-900 mt-1 leading-tight">
              {user.name}
            </h1>
            <p className="text-xs sm:text-[13px] text-slate-600 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{user.position}</span>
              <span className="text-slate-300">·</span>
              <span>{user.department}</span>
              <span className="text-slate-300">·</span>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {user.employee_code}
              </span>
              {user.manager_name && (
                <>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-500">
                    Reports to {user.manager_name}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2">
              <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">
                WITA · UTC+8
              </p>
              <p className="font-mono text-lg font-semibold text-slate-900 leading-tight mt-0.5 tabular-nums">
                <WibClock />
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate("attendance")}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs sm:text-[13px] px-4 py-3 rounded-lg inline-flex items-center gap-2 transition cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              {!todayAttendance?.clock_in_at
                ? "Clock In"
                : !todayAttendance?.clock_out_at
                  ? "Clock Out"
                  : "Attendance Log"}
            </button>
          </div>
        </div>
      </section>

      {/* Architectural 4-Column KPI Ledger Strip */}
      <section className="bg-white rounded-xl border border-slate-200 grid grid-cols-2 xl:grid-cols-4 divide-y xl:divide-y-0 divide-x divide-slate-200/80 overflow-hidden">
        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-[11px] font-semibold text-slate-500 truncate">
              Today&apos;s Shift
            </span>
            <AttendanceStatusBadge
              status={todayAttendance?.clock_in_status}
              type="in"
            />
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <p className="text-[10px] text-slate-400 uppercase font-semibold tracking-wide">
                In
              </p>
              <p className="font-mono text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                {formatTimeWIB(todayAttendance?.clock_in_at)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-slate-400 uppercase font-semibold tracking-wide">
                Out
              </p>
              <p className="font-mono text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                {formatTimeWIB(todayAttendance?.clock_out_at)}
              </p>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <span className="text-[11px] font-semibold text-slate-500 block mb-2">
            Monthly Attendance
          </span>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums leading-none">
            {summary.monthAttendance.total_days}
            <span className="font-sans text-xs font-medium text-slate-400 ml-1.5">
              days
            </span>
          </p>
          <p className="text-[11px] text-slate-500 mt-2 tabular-nums">
            On time{" "}
            <strong className="font-semibold text-emerald-700">
              {summary.monthAttendance.on_time_days}
            </strong>{" "}
            · Late{" "}
            <strong className="font-semibold text-amber-700">
              {summary.monthAttendance.late_days}
            </strong>
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <span className="text-[11px] font-semibold text-slate-500 block mb-2">
            Annual Leave Balance
          </span>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums leading-none">
            {remainingLeave}
            <span className="font-sans text-xs font-medium text-slate-400 ml-1">
              / {user.annual_leave_quota} days
            </span>
          </p>
          <div className="mt-3 h-1 rounded-full bg-slate-100 overflow-hidden">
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

        <div className="p-4 sm:p-5">
          <span className="text-[11px] font-semibold text-slate-500 block mb-2">
            Pending Requests
          </span>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums leading-none">
            {summary.myPendingRequests}
            <span className="font-sans text-xs font-medium text-slate-400 ml-1.5">
              open
            </span>
          </p>
          <p className="text-[11px] text-slate-500 mt-2">
            Awaiting Manager / HR review
          </p>
        </div>
      </section>

      {/* Latest Salary / Payslip Ready Strip */}
      {latestPayslip && (
        <div className="bg-white border border-slate-200 border-l-[3px] border-l-emerald-700 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs sm:text-[13px] font-semibold text-slate-900">
                Payslip Issued — {formatMonthLabelID(latestPayslip.period_month)}
              </p>
              <PayrollStatusBadge status={latestPayslip.status} />
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Take Home Pay:{" "}
              <strong className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatRupiah(latestPayslip.net_salary)}
              </strong>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setViewPayslip(latestPayslip)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-semibold cursor-pointer transition"
            >
              <Eye className="w-3.5 h-3.5" />
              View
            </button>
            <button
              type="button"
              onClick={() => downloadPayslipPdf(latestPayslip, settings)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer transition"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>
          </div>
        </div>
      )}

      {/* Direct Manager Team Approvals Strip */}
      {summary.team && summary.team.directReportsCount > 0 && (
        <div className="bg-white border border-slate-200 border-l-[3px] border-l-indigo-600 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
              <Users className="w-3.5 h-3.5 text-indigo-600" />
              My Team ({summary.team.directReportsCount}) · Step 1 Review
            </span>
            <span className="tabular-nums">
              Requests:{" "}
              <strong className="font-mono text-slate-900">
                {summary.team.pendingRequests}
              </strong>
            </span>
            <span className="tabular-nums">
              Attendance:{" "}
              <strong className="font-mono text-amber-700">
                {summary.team.pendingAttendances}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate("org", undefined, "requests")}
              className="px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-semibold cursor-pointer transition"
            >
              Team Requests
            </button>
            <button
              type="button"
              onClick={() => onNavigate("org", undefined, "attendance")}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer transition"
            >
              Team Attendance
            </button>
          </div>
        </div>
      )}

      {/* HR Admin Compact Operations Strip */}
      {user.role === "hrd" && summary.hrd && (
        <div className="bg-[#132622] text-[#f4f1ea] border border-[#223d37] rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#b9cbc5]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#faf8f3]">
              <ShieldCheck className="w-4 h-4 text-[#c7a76c]" />
              HR Operations
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Users className="w-3.5 h-3.5 text-[#8fb8ad]" />
              Present:{" "}
              <strong className="font-mono text-[#faf8f3]">
                {summary.hrd.presentToday}/{summary.hrd.totalEmployees}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <ClipboardList className="w-3.5 h-3.5 text-[#c7a76c]" />
              Requests (Step 2):{" "}
              <strong className="font-mono text-[#f3d8a3]">
                {summary.hrd.pendingRequests}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#8fb8ad]" />
              Attendance (Step 2):{" "}
              <strong className="font-mono text-[#b7e4d7]">
                {summary.hrd.pendingAttendances ?? 0}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <HeartHandshake className="w-3.5 h-3.5 text-[#c7a76c]" />
              HR Care:{" "}
              <strong className="font-mono text-[#faf8f3]">
                {summary.hrd.openConsultations ?? 0}
              </strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => onNavigate("hrd")}
            className="bg-[#f4f1ea] hover:bg-white text-[#132622] text-xs font-semibold px-3.5 py-2 rounded-lg inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition"
          >
            Open HR Admin
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Balanced 2-Column Main Grid: Quiet Monochrome Directory + Announcements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Restrained Self-Service Directory (zero rainbow icon-tile soup) */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-display text-lg font-medium text-slate-900">
              Self-Service Directory
            </h2>
            <span className="text-[11px] text-slate-400">
              Direct shortcuts
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.title}
                  type="button"
                  onClick={act.onClick}
                  className="group flex flex-col items-start p-3.5 rounded-lg border border-slate-200/90 hover:border-indigo-300 hover:bg-slate-50/80 text-left transition cursor-pointer"
                >
                  <div className="w-full flex items-center justify-between mb-2">
                    <Icon className="w-4 h-4 text-slate-500 group-hover:text-indigo-600 transition" />
                    <ArrowRight className="w-3 h-3 text-slate-300 group-hover:text-indigo-600 transition" />
                  </div>
                  <span className="font-semibold text-slate-900 text-xs">
                    {act.title}
                  </span>
                  <span className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                    {act.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Internal Announcements Bulletin */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-slate-500" />
              <h2 className="font-display text-lg font-medium text-slate-900">
                Bulletin
              </h2>
            </div>
            {user.role === "hrd" && (
              <button
                type="button"
                onClick={() => onNavigate("hrd")}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
              >
                Manage →
              </button>
            )}
          </div>

          {announcements.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400 my-auto">
              No announcements right now.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 overflow-y-auto max-h-80">
              {announcements.map((ann) => (
                <div
                  key={ann.id}
                  className={`p-4 ${
                    ann.is_pinned ? "bg-slate-50/70" : "bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                    <AnnouncementCategoryBadge category={ann.category} />
                    {ann.is_pinned && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                        <Pin className="w-2.5 h-2.5" />
                        Pinned
                      </span>
                    )}
                    <span className="font-mono text-[10px] text-slate-400 ml-auto tabular-nums">
                      {formatDateID(ann.created_at)}
                    </span>
                  </div>
                  <h3 className="text-[13px] font-semibold text-slate-900">
                    {ann.title}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-3 leading-relaxed max-w-[60ch]">
                    {ann.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {viewPayslip && (
        <PayslipModal
          payroll={viewPayslip}
          settings={settings}
          onClose={() => setViewPayslip(null)}
        />
      )}
    </div>
  );
}
