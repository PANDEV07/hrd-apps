"use client";

import type {
  AnnouncementCategory,
  AttendanceApprovalStatus,
  PayrollStatus,
  RequestStatus,
  RequestType,
} from "@/lib/types";
import {
  ANNOUNCEMENT_CATEGORY_LABELS,
  ATTENDANCE_APPROVAL_LABELS,
  PAYROLL_STATUS_LABELS,
  REQUEST_STATUS_LABELS,
  REQUEST_TYPE_LABELS,
} from "@/lib/types";

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  const styles: Record<RequestStatus, string> = {
    pending: "bg-amber-50 text-amber-700 ring-amber-600/20",
    approved: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    rejected: "bg-rose-50 text-rose-700 ring-rose-600/20",
    cancelled: "bg-slate-100 text-slate-600 ring-slate-500/20",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${styles[status]}`}
    >
      {REQUEST_STATUS_LABELS[status]}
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
  const safe: AttendanceApprovalStatus =
    status === "approved" || status === "rejected" ? status : "pending";
  const styles: Record<AttendanceApprovalStatus, string> = {
    pending: "bg-amber-50 text-amber-700 ring-amber-600/20",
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
