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
  AnnouncementPriorityBadge,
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
  onOpenAnnouncementPopup?: () => void;
}

export function DashboardHome({
  user,
  settings,
  todayAttendance,
  announcements,
  latestPayslip,
  summary,
  onNavigate,
  onOpenAnnouncementPopup,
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
    iconStyle: string;
    onClick: () => void;
  }> = [
    {
      title: "Attendance",
      subtitle: "GPS & camera clock-in",
      icon: Camera,
      iconStyle: "bg-emerald-50 text-emerald-600",
      onClick: () => onNavigate("attendance"),
    },
    {
      title: "Leave Request",
      subtitle: "Annual & special leave",
      icon: Calendar,
      iconStyle: "bg-indigo-50 text-indigo-600",
      onClick: () => onNavigate("leave", "cuti"),
    },
    {
      title: "Sick Leave",
      subtitle: "Report illness & note",
      icon: Stethoscope,
      iconStyle: "bg-rose-50 text-rose-600",
      onClick: () => onNavigate("leave", "sakit"),
    },
    {
      title: "Early / Late",
      subtitle: "Schedule permission",
      icon: Clock,
      iconStyle: "bg-amber-50 text-amber-600",
      onClick: () => onNavigate("leave", "izin_pulang_cepat"),
    },
    {
      title: "Overtime",
      subtitle: "Log overtime hours",
      icon: Timer,
      iconStyle: "bg-purple-50 text-purple-600",
      onClick: () => onNavigate("leave", "lembur"),
    },
    {
      title: "Correction",
      subtitle: "Fix missed clock-in/out",
      icon: FileEdit,
      iconStyle: "bg-teal-50 text-teal-600",
      onClick: () => onNavigate("leave", "koreksi_absensi"),
    },
    {
      title: "Payslips",
      subtitle: "Salary & PDF export",
      icon: Banknote,
      iconStyle: "bg-sky-50 text-sky-600",
      onClick: () => onNavigate("payslip"),
    },
    {
      title: "HR Care",
      subtitle: "Consult & anonymous talk",
      icon: HeartHandshake,
      iconStyle: "bg-pink-50 text-pink-600",
      onClick: () => onNavigate("care"),
    },
    {
      title: "SOP & PP",
      subtitle: "Company rules & guides",
      icon: BookOpen,
      iconStyle: "bg-emerald-50 text-emerald-700",
      onClick: () => onNavigate("policies"),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Compact Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-blue-700 p-5 sm:p-6 text-white shadow-sm relative overflow-hidden">
        <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-white/10 blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
              {settings?.company_name || "HR Portal"} • {formatFullDateID()}
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold mt-1 tracking-tight">
              Hello, {user.name}
            </h1>
            <p className="text-xs sm:text-sm text-indigo-100 mt-0.5">
              {user.position} • {user.department} ({user.employee_code})
              {user.manager_name ? ` • Reports to ${user.manager_name}` : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-xl px-4 py-2">
              <p className="text-[10px] text-indigo-100 font-medium uppercase tracking-wider">
                WITA Time
              </p>
              <p className="font-mono text-lg sm:text-xl font-extrabold tracking-wider leading-tight">
                <WibClock />
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate("attendance")}
              className="bg-white text-indigo-700 hover:bg-indigo-50 font-bold text-xs sm:text-sm px-4 py-3 rounded-xl shadow-xs inline-flex items-center gap-2 transition cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              {!todayAttendance?.clock_in_at
                ? "Clock In"
                : !todayAttendance?.clock_out_at
                  ? "Clock Out"
                  : "Attendance"}
            </button>
          </div>
        </div>
      </div>

      {/* Compact 4-Column KPI Row */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4">
          <div className="flex items-center justify-between gap-1 mb-2">
            <span className="text-[11px] font-semibold text-slate-500 truncate">
              Today
            </span>
            <AttendanceStatusBadge
              status={todayAttendance?.clock_in_status}
              type="in"
            />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <p className="text-[10px] text-slate-400 uppercase font-semibold">
                In
              </p>
              <p className="text-sm sm:text-base font-extrabold text-slate-900">
                {formatTimeWIB(todayAttendance?.clock_in_at)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-slate-400 uppercase font-semibold">
                Out
              </p>
              <p className="text-sm sm:text-base font-extrabold text-slate-900">
                {formatTimeWIB(todayAttendance?.clock_out_at)}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold text-slate-500">
              Monthly Attendance
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          </div>
          <p className="text-xl font-extrabold text-slate-900">
            {summary.monthAttendance.total_days}{" "}
            <span className="text-xs font-semibold text-slate-400">days</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            On time{" "}
            <strong className="text-emerald-600">
              {summary.monthAttendance.on_time_days}
            </strong>{" "}
            • Late{" "}
            <strong className="text-amber-600">
              {summary.monthAttendance.late_days}
            </strong>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold text-slate-500">
              Leave Balance
            </span>
            <Calendar className="w-4 h-4 text-indigo-500 shrink-0" />
          </div>
          <p className="text-xl font-extrabold text-slate-900">
            {remainingLeave}{" "}
            <span className="text-xs font-semibold text-slate-400">
              / {user.annual_leave_quota} d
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

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold text-slate-500">
              Pending Requests
            </span>
            <ClipboardList className="w-4 h-4 text-amber-500 shrink-0" />
          </div>
          <p className="text-xl font-extrabold text-slate-900">
            {summary.myPendingRequests}{" "}
            <span className="text-xs font-semibold text-slate-400">open</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Awaiting Manager / HR
          </p>
        </div>
      </div>

      {/* Latest Salary / Payslip Ready Banner (shown once salary is published or paid) */}
      {latestPayslip && (
        <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Banknote className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs sm:text-sm font-bold text-emerald-950">
                  Salary Issued — {formatMonthLabelID(latestPayslip.period_month)}
                </p>
                <PayrollStatusBadge status={latestPayslip.status} />
              </div>
              <p className="text-xs text-emerald-800 mt-0.5">
                Take Home Pay:{" "}
                <strong className="font-extrabold">
                  {formatRupiah(latestPayslip.net_salary)}
                </strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setViewPayslip(latestPayslip)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-emerald-100/70 text-emerald-900 border border-emerald-300 text-xs font-bold cursor-pointer transition"
            >
              <Eye className="w-3.5 h-3.5" />
              View
            </button>
            <button
              type="button"
              onClick={() => downloadPayslipPdf(latestPayslip, settings)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-xs transition"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>
          </div>
        </div>
      )}

      {/* Direct Manager Team Approvals Strip */}
      {summary.team && summary.team.directReportsCount > 0 && (
        <div className="bg-indigo-50/80 border border-indigo-200 rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-indigo-900">
              <span className="font-bold">
                My Team ({summary.team.directReportsCount}) — Step 1
              </span>
              <span>
                Requests:{" "}
                <strong className="text-indigo-700">
                  {summary.team.pendingRequests}
                </strong>
              </span>
              <span>
                Attendance:{" "}
                <strong className="text-amber-700">
                  {summary.team.pendingAttendances}
                </strong>
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate("org", undefined, "requests")}
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-indigo-100/70 text-indigo-800 border border-indigo-200 text-xs font-bold cursor-pointer"
            >
              Team Requests
            </button>
            <button
              type="button"
              onClick={() => onNavigate("org", undefined, "attendance")}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              Team Attendance
            </button>
          </div>
        </div>
      )}

      {/* HR Admin Compact Strip */}
      {user.role === "hrd" && summary.hrd && (
        <div className="bg-slate-900 text-white rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-indigo-300" />
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
              <span className="font-bold text-white">HR Overview</span>
              <span className="inline-flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-sky-400" />
                Present:{" "}
                <strong className="text-white">
                  {summary.hrd.presentToday}/{summary.hrd.totalEmployees}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <ClipboardList className="w-3.5 h-3.5 text-amber-400" />
                HR Requests (Step 2):{" "}
                <strong className="text-amber-300">
                  {summary.hrd.pendingRequests}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                HR Attendance (Step 2):{" "}
                <strong className="text-emerald-300">
                  {summary.hrd.pendingAttendances ?? 0}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <HeartHandshake className="w-3.5 h-3.5 text-pink-400" />
                HR Care:{" "}
                <strong className="text-pink-300">
                  {summary.hrd.openConsultations ?? 0}
                </strong>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate("hrd")}
            className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-3.5 py-2 rounded-xl inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            HR Admin
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Balanced 2-Column Main Grid: Quick Actions + Announcements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Compact Quick Actions */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-sm font-bold text-slate-900">Quick Actions</h2>
            <span className="text-[11px] text-slate-400">Self-Service</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.title}
                  type="button"
                  onClick={act.onClick}
                  className="group flex flex-col items-start p-3.5 rounded-xl border border-slate-200/80 hover:border-indigo-300 hover:bg-indigo-50/30 text-left transition cursor-pointer"
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center mb-2.5 group-hover:scale-105 transition ${act.iconStyle}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="font-bold text-slate-900 text-xs">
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

        {/* Right: Compact Announcements */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Announcements
              </h2>
            </div>
            <div className="flex items-center gap-2.5">
              {announcements.length > 0 && onOpenAnnouncementPopup && (
                <button
                  type="button"
                  onClick={onOpenAnnouncementPopup}
                  className="text-[11px] font-bold text-slate-600 hover:text-indigo-600 cursor-pointer"
                >
                  Open Popup
                </button>
              )}
              {user.role === "hrd" && (
                <button
                  type="button"
                  onClick={() => onNavigate("hrd")}
                  className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                >
                  Manage →
                </button>
              )}
            </div>
          </div>

          {announcements.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400 my-auto">
              No announcements right now.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 overflow-y-auto max-h-72">
              {announcements.map((ann) => (
                <div
                  key={ann.id}
                  className={`p-4 ${
                    ann.priority === "critical"
                      ? "bg-rose-50/40"
                      : ann.priority === "warning"
                        ? "bg-amber-50/40"
                        : ann.is_pinned
                          ? "bg-indigo-50/30"
                          : "bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <AnnouncementPriorityBadge priority={ann.priority} />
                    <AnnouncementCategoryBadge category={ann.category} />
                    {ann.is_pinned && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded-full">
                        <Pin className="w-2.5 h-2.5" />
                        Pinned
                      </span>
                    )}
                    <span className="text-[10px] text-slate-400 ml-auto">
                      {formatDateID(ann.created_at)}
                    </span>
                  </div>
                  <h3 className="text-xs font-bold text-slate-900">
                    {ann.title}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-3 leading-relaxed">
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
