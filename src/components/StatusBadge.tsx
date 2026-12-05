"use client";

import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  MinusCircle,
  XCircle,
} from "lucide-react";
import type {
  AnnouncementCategory,
  AnnouncementPriority,
  AttendanceApprovalStatus,
  ConsultationMode,
  ConsultationStatus,
  PayrollStatus,
  RequestStatus,
  RequestType,
  StageDecision,
} from "@/lib/types";
import {
  ANNOUNCEMENT_CATEGORY_LABELS,
  ANNOUNCEMENT_PRIORITY_LABELS,
  ATTENDANCE_APPROVAL_LABELS,
  CONSULTATION_MODE_LABELS,
  CONSULTATION_STATUS_LABELS,
  PAYROLL_STATUS_LABELS,
  REQUEST_STATUS_LABELS,
  REQUEST_TYPE_LABELS,
} from "@/lib/types";

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  const styles: Record<RequestStatus, string> = {
    pending: "bg-amber-50 text-amber-700 ring-amber-600/20",
    pending_manager: "bg-amber-50 text-amber-700 ring-amber-600/20",
    pending_hr: "bg-sky-50 text-sky-700 ring-sky-600/20",
    approved: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    rejected: "bg-rose-50 text-rose-700 ring-rose-600/20",
    cancelled: "bg-slate-100 text-slate-600 ring-slate-500/20",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${styles[status] || styles.pending_manager}`}
    >
      {REQUEST_STATUS_LABELS[status] || status}
    </span>
  );
}

export function RequestTypeBadge({ type }: { type: RequestType }) {
  const styles: Record<RequestType, string> = {
    cuti: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
    sakit: "bg-rose-50 text-rose-700 ring-rose-600/20",
    izin_pulang_cepat: "bg-orange-50 text-orange-700 ring-orange-600/20",
    izin_datang_terlambat: "bg-sky-50 text-sky-700 ring-sky-600/20",
    lembur: "bg-purple-50 text-purple-700 ring-purple-600/20",
    koreksi_absensi: "bg-teal-50 text-teal-700 ring-teal-600/20",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${styles[type]}`}
    >
      {REQUEST_TYPE_LABELS[type]}
    </span>
  );
}

export function AnnouncementCategoryBadge({
  category,
}: {
  category: AnnouncementCategory;
}) {
  const styles: Record<AnnouncementCategory, string> = {
    info: "bg-sky-50 text-sky-700 ring-sky-600/20",
    penting: "bg-rose-50 text-rose-700 ring-rose-600/20",
    acara: "bg-purple-50 text-purple-700 ring-purple-600/20",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${styles[category]}`}
    >
      {ANNOUNCEMENT_CATEGORY_LABELS[category]}
    </span>
  );
}

export function AnnouncementPriorityBadge({
  priority = "normal",
}: {
  priority?: AnnouncementPriority | string | null;
}) {
  const safe: AnnouncementPriority =
    priority === "critical" || priority === "warning" || priority === "normal"
      ? priority
      : "normal";

  if (safe === "critical") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold bg-rose-600 text-white shadow-xs">
        <AlertOctagon className="w-3 h-3 shrink-0" />
        {ANNOUNCEMENT_PRIORITY_LABELS.critical}
      </span>
    );
  }

  if (safe === "warning") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-800 ring-1 ring-inset ring-amber-600/30">
        <AlertTriangle className="w-3 h-3 shrink-0" />
        {ANNOUNCEMENT_PRIORITY_LABELS.warning}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
      <Info className="w-3 h-3 shrink-0" />
      {ANNOUNCEMENT_PRIORITY_LABELS.normal}
    </span>
  );
}

export function PayrollStatusBadge({ status }: { status: PayrollStatus }) {
  const styles: Record<PayrollStatus, string> = {
    draft: "bg-slate-100 text-slate-600 ring-slate-500/20",
    published: "bg-sky-50 text-sky-700 ring-sky-600/20",
    paid: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${styles[status]}`}
    >
      {PAYROLL_STATUS_LABELS[status]}
    </span>
  );
}

export function AttendanceApprovalBadge({
  status,
}: {
  status: AttendanceApprovalStatus | string | null | undefined;
}) {
  const validStatuses: AttendanceApprovalStatus[] = [
    "pending",
    "pending_manager",
    "pending_hr",
    "approved",
    "rejected",
  ];
  const safe: AttendanceApprovalStatus = validStatuses.includes(
    status as AttendanceApprovalStatus
  )
    ? (status as AttendanceApprovalStatus)
    : "pending_manager";

  const styles: Record<AttendanceApprovalStatus, string> = {
    pending: "bg-amber-50 text-amber-700 ring-amber-600/20",
    pending_manager: "bg-amber-50 text-amber-700 ring-amber-600/20",
    pending_hr: "bg-sky-50 text-sky-700 ring-sky-600/20",
    approved: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    rejected: "bg-rose-50 text-rose-700 ring-rose-600/20",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${styles[safe]}`}
    >
      {ATTENDANCE_APPROVAL_LABELS[safe]}
    </span>
  );
}

export function ApprovalStepper({
  status,
  managerStatus,
  managerName,
  managerReviewerName,
  managerNote,
  hrReviewerName,
  hrNote,
}: {
  status: RequestStatus | AttendanceApprovalStatus;
  managerStatus?: StageDecision;
  managerName?: string | null;
  managerReviewerName?: string | null;
  managerNote?: string | null;
  hrReviewerName?: string | null;
  hrNote?: string | null;
}) {
  const resolvedMgrStatus: StageDecision =
    managerStatus ||
    (status === "pending_hr" || status === "approved"
      ? "approved"
      : status === "rejected" && !hrReviewerName
        ? "rejected"
        : "pending");

  const hrStageState: "waiting" | "pending" | "approved" | "rejected" | "skipped" =
    status === "approved"
      ? "approved"
      : status === "pending_hr"
        ? "pending"
        : status === "rejected"
          ? resolvedMgrStatus === "rejected"
            ? "skipped"
            : "rejected"
          : status === "cancelled"
            ? "skipped"
            : "waiting";

  const renderStepIcon = (state: string) => {
    if (state === "approved") {
      return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />;
    }
    if (state === "rejected") {
      return <XCircle className="w-4 h-4 text-rose-600 shrink-0" />;
    }
    if (state === "skipped") {
      return <MinusCircle className="w-4 h-4 text-slate-400 shrink-0" />;
    }
    if (state === "pending") {
      return <Clock className="w-4 h-4 text-amber-500 shrink-0" />;
    }
    return <Clock className="w-4 h-4 text-slate-300 shrink-0" />;
  };

  const mgrLabel =
    resolvedMgrStatus === "approved"
      ? "Approved"
      : resolvedMgrStatus === "rejected"
        ? "Rejected"
        : resolvedMgrStatus === "skipped"
          ? "Direct to HR"
          : "Awaiting Review";

  const hrLabel =
    hrStageState === "approved"
      ? "Approved"
      : hrStageState === "rejected"
        ? "Rejected"
        : hrStageState === "pending"
          ? "Awaiting Review"
          : hrStageState === "skipped"
            ? "Not Reached"
            : "Waiting Step 1";

  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
        2-Stage Approval Progress
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {/* Step 1: Direct Manager */}
        <div
          className={`rounded-xl border p-3 bg-white ${
            resolvedMgrStatus === "approved"
              ? "border-emerald-200"
              : resolvedMgrStatus === "rejected"
                ? "border-rose-200"
                : resolvedMgrStatus === "pending"
                  ? "border-amber-200"
                  : "border-slate-200"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-900">
              1. Direct Manager
            </span>
            {renderStepIcon(resolvedMgrStatus)}
          </div>
          <p className="text-[11px] font-semibold text-slate-600 mt-1">
            {mgrLabel}
            {managerReviewerName
              ? ` • ${managerReviewerName}`
              : managerName && resolvedMgrStatus !== "skipped"
                ? ` • ${managerName}`
                : ""}
          </p>
          {managerNote && (
            <p className="text-[11px] text-slate-500 mt-1 italic">
              &ldquo;{managerNote}&rdquo;
            </p>
          )}
        </div>

        {/* Step 2: HR Admin */}
        <div
          className={`rounded-xl border p-3 bg-white ${
            hrStageState === "approved"
              ? "border-emerald-200"
              : hrStageState === "rejected"
                ? "border-rose-200"
                : hrStageState === "pending"
                  ? "border-sky-200"
                  : "border-slate-200"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-900">
              2. HR Admin (Final)
            </span>
            {renderStepIcon(hrStageState)}
          </div>
          <p className="text-[11px] font-semibold text-slate-600 mt-1">
            {hrLabel}
            {hrReviewerName ? ` • ${hrReviewerName}` : ""}
          </p>
          {hrNote && (
            <p className="text-[11px] text-slate-500 mt-1 italic">
              &ldquo;{hrNote}&rdquo;
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function AttendanceStatusBadge({
  status,
  type,
}: {
  status: string | null | undefined;
  type: "in" | "out";
}) {
  if (!status) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
        Not recorded
      </span>
    );
  }

  if (type === "in") {
    if (status === "on_time") {
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
          On Time
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20">
        Late
      </span>
    );
  }

  if (status === "early_leave") {
    return (
      <span className="inline-flex items-center rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-orange-700 ring-1 ring-inset ring-orange-600/20">
        Early Leave
      </span>
    );
  }
  if (status === "overtime") {
    return (
      <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
        Overtime
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
      Normal
    </span>
  );
}

export function ConsultationStatusBadge({
  status,
}: {
  status: ConsultationStatus;
}) {
  const styles: Record<ConsultationStatus, string> = {
    open: "bg-amber-50 text-amber-700 ring-amber-600/20",
    in_review: "bg-sky-50 text-sky-700 ring-sky-600/20",
    scheduled: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
    resolved: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    closed: "bg-slate-100 text-slate-600 ring-slate-500/20",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${styles[status] || styles.open}`}
    >
      {CONSULTATION_STATUS_LABELS[status] || status}
    </span>
  );
}

export function ConsultationModeBadge({ mode }: { mode: ConsultationMode }) {
  const styles: Record<ConsultationMode, string> = {
    curhat: "bg-pink-50 text-pink-700 ring-pink-600/20",
    administrative: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
    workplace_issue: "bg-orange-50 text-orange-700 ring-orange-600/20",
    career: "bg-teal-50 text-teal-700 ring-teal-600/20",
    other: "bg-slate-100 text-slate-700 ring-slate-500/20",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${styles[mode] || styles.other}`}
    >
      {CONSULTATION_MODE_LABELS[mode] || mode}
    </span>
  );
}
