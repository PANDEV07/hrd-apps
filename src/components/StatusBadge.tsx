"use client";

import { CheckCircle2, Clock, MinusCircle, XCircle } from "lucide-react";
import type {
  AnnouncementCategory,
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
  ATTENDANCE_APPROVAL_LABELS,
  CONSULTATION_MODE_LABELS,
  CONSULTATION_STATUS_LABELS,
  PAYROLL_STATUS_LABELS,
  REQUEST_STATUS_LABELS,
  REQUEST_TYPE_LABELS,
} from "@/lib/types";

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  const styles: Record<RequestStatus, { badge: string; dot: string }> = {
    pending: {
      badge: "bg-amber-50 text-amber-800 border-amber-200",
      dot: "bg-amber-500",
    },
    pending_manager: {
      badge: "bg-amber-50 text-amber-800 border-amber-200",
      dot: "bg-amber-500",
    },
    pending_hr: {
      badge: "bg-sky-50 text-sky-800 border-sky-200",
      dot: "bg-sky-500",
    },
    approved: {
      badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
      dot: "bg-emerald-600",
    },
    rejected: {
      badge: "bg-rose-50 text-rose-700 border-rose-200",
      dot: "bg-rose-600",
    },
    cancelled: {
      badge: "bg-slate-100 text-slate-600 border-slate-200",
      dot: "bg-slate-400",
    },
  };

  const s = styles[status] || styles.pending_manager;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold border ${s.badge}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${s.dot}`} />
      {REQUEST_STATUS_LABELS[status] || status}
    </span>
  );
}

export function RequestTypeBadge({ type }: { type: RequestType }) {
  const styles: Record<RequestType, string> = {
    cuti: "bg-indigo-50 text-indigo-800 border-indigo-200",
    sakit: "bg-rose-50 text-rose-700 border-rose-200",
    izin_pulang_cepat: "bg-orange-50 text-orange-800 border-orange-200",
    izin_datang_terlambat: "bg-sky-50 text-sky-800 border-sky-200",
    lembur: "bg-slate-100 text-slate-700 border-slate-200",
    koreksi_absensi: "bg-teal-50 text-teal-800 border-teal-200",
  };

  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold border ${styles[type]}`}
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
    info: "bg-slate-100 text-slate-700 border-slate-200",
    penting: "bg-rose-50 text-rose-700 border-rose-200",
    acara: "bg-amber-50 text-amber-800 border-amber-200",
  };

  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide border ${styles[category]}`}
    >
      {ANNOUNCEMENT_CATEGORY_LABELS[category]}
    </span>
  );
}

export function PayrollStatusBadge({ status }: { status: PayrollStatus }) {
  const styles: Record<PayrollStatus, { badge: string; dot: string }> = {
    draft: {
      badge: "bg-slate-100 text-slate-600 border-slate-200",
      dot: "bg-slate-400",
    },
    published: {
      badge: "bg-sky-50 text-sky-800 border-sky-200",
      dot: "bg-sky-500",
    },
    paid: {
      badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
      dot: "bg-emerald-600",
    },
  };

  const s = styles[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold border ${s.badge}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${s.dot}`} />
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
    pending: "bg-amber-50 text-amber-800 border-amber-200",
    pending_manager: "bg-amber-50 text-amber-800 border-amber-200",
    pending_hr: "bg-sky-50 text-sky-800 border-sky-200",
    approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
    rejected: "bg-rose-50 text-rose-700 border-rose-200",
  };

  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold border ${styles[safe]}`}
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
      <span className="inline-flex items-center rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-500">
        Not recorded
      </span>
    );
  }

  if (type === "in") {
    if (status === "on_time") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 border border-emerald-200">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
          On Time
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        Late
      </span>
    );
  }

  if (status === "early_leave") {
    return (
      <span className="inline-flex items-center rounded-md bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-800 border border-orange-200">
        Early Leave
      </span>
    );
  }
  if (status === "overtime") {
    return (
      <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-800 border border-indigo-200">
        Overtime
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 border border-emerald-200">
      Normal
    </span>
  );
}

export function ConsultationStatusBadge({
  status,
}: {
  status: ConsultationStatus;
}) {
  const styles: Record<ConsultationStatus, { badge: string; dot: string }> = {
    open: {
      badge: "bg-amber-50 text-amber-800 border-amber-200",
      dot: "bg-amber-500",
    },
    in_review: {
      badge: "bg-sky-50 text-sky-800 border-sky-200",
      dot: "bg-sky-500",
    },
    scheduled: {
      badge: "bg-indigo-50 text-indigo-800 border-indigo-200",
      dot: "bg-indigo-600",
    },
    resolved: {
      badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
      dot: "bg-emerald-600",
    },
    closed: {
      badge: "bg-slate-100 text-slate-600 border-slate-200",
      dot: "bg-slate-400",
    },
  };
  const s = styles[status] || styles.open;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold border ${s.badge}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${s.dot}`} />
      {CONSULTATION_STATUS_LABELS[status] || status}
    </span>
  );
}

export function ConsultationModeBadge({ mode }: { mode: ConsultationMode }) {
  const styles: Record<ConsultationMode, string> = {
    curhat: "bg-rose-50 text-rose-700 border-rose-200",
    administrative: "bg-indigo-50 text-indigo-800 border-indigo-200",
    workplace_issue: "bg-orange-50 text-orange-800 border-orange-200",
    career: "bg-teal-50 text-teal-800 border-teal-200",
    other: "bg-slate-100 text-slate-700 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold border ${styles[mode] || styles.other}`}
    >
      {CONSULTATION_MODE_LABELS[mode] || mode}
    </span>
  );
}
