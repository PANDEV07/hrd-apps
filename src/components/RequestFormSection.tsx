"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileEdit,
  FileText,
  Paperclip,
  Plus,
  Send,
  Sparkles,
  Stethoscope,
  Timer,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  HrRequestRecord,
  PublicHolidayRecord,
  RequestType,
  UserProfile,
} from "@/lib/types";
import { REQUEST_TYPE_LABELS } from "@/lib/types";
import {
  calculateInclusiveDays,
  formatDateID,
  getJakartaDateString,
  timeToMinutes,
} from "@/lib/time";
import { fetchWithCache, getCached, invalidateCache } from "@/lib/clientCache";
import { RequestStatusBadge, RequestTypeBadge } from "./StatusBadge";

interface RequestFormSectionProps {
  initialType?: RequestType;
  user: UserProfile;
  onUpdated: () => void;
}

const LEAVE_TYPE_OPTIONS: Array<{
  value: RequestType;
  label: string;
  description: string;
}> = [
  {
    value: "cuti",
    label: "Leave Request",
    description:
      "Annual, religious holiday, marriage, maternity, bereavement, or personal leave",
  },
  {
    value: "sakit",
    label: "Sick Leave",
    description: "Medical absence with optional doctor's note attachment",
  },
  {
    value: "izin_pulang_cepat",
    label: "Early Leave Permission",
    description: "Leave the office earlier than standard working hours",
  },
  {
    value: "izin_datang_terlambat",
    label: "Late Arrival Permission",
    description: "Arrive at the office later than standard start time",
  },
  {
    value: "lembur",
    label: "Overtime Request",
    description: "Submit overtime working hours beyond normal schedule",
  },
  {
    value: "koreksi_absensi",
    label: "Attendance Correction",
    description:
      "Correct clock-in/out times for missed punches or GPS/device issues",
  },
];

const CATEGORIES_BY_TYPE: Record<RequestType, string[]> = {
  cuti: [
    "Annual Leave",
    "Religious Holiday Leave",
    "Personal Leave",
    "Marriage Leave",
    "Maternity Leave",
    "Bereavement Leave",
  ],
  sakit: ["Outpatient", "Inpatient / Hospitalization", "Doctor Recommended Rest"],
  izin_pulang_cepat: [
    "Medical Appointment",
    "Family Matter",
    "Urgent Personal Matter",
    "External Duty / Client Visit",
  ],
  izin_datang_terlambat: [
    "Transportation Issue",
    "Medical Appointment",
    "Family Matter",
    "Urgent Personal Matter",
    "External Duty / Client Visit",
  ],
  lembur: [
    "Weekday Overtime",
    "Weekend / Holiday Overtime",
    "Urgent Project Deadline",
    "Special Operations / Maintenance",
  ],
  koreksi_absensi: [
    "Missed Clock-Out",
    "Missed Clock-In",
    "Missed Clock-In & Clock-Out",
    "GPS / Signal Issue",
    "App / Device Issue",
  ],
};

const RELIGION_BADGE_STYLES: Record<string, string> = {
  Islam: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Christian: "bg-sky-50 text-sky-700 border-sky-200",
  Hindu: "bg-amber-50 text-amber-700 border-amber-200",
  Buddhist: "bg-violet-50 text-violet-700 border-violet-200",
  Confucian: "bg-rose-50 text-rose-700 border-rose-200",
  National: "bg-slate-100 text-slate-600 border-slate-200",
};

const RELIGION_OPTIONS = [
  "Islam",
  "Christian",
  "Hindu",
  "Buddhist",
  "Confucian",
  "National",
];

function computeHours(startHHMM: string, endHHMM: string): number {
  if (!startHHMM || !endHHMM) return 0;
  const s = timeToMinutes(startHHMM);
  let e = timeToMinutes(endHHMM);
  if (e <= s) e += 24 * 60;
  return Math.round(((e - s) / 60) * 100) / 100;
}

export function RequestFormSection({
  initialType = "cuti",
  user,
  onUpdated,
}: RequestFormSectionProps) {
  const today = getJakartaDateString();

  const [requestType, setRequestType] = useState<RequestType>(initialType);
  const [subCategory, setSubCategory] = useState(
    CATEGORIES_BY_TYPE[initialType][0]
  );
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [requestedTime, setRequestedTime] = useState("15:00");
  const [endTime, setEndTime] = useState("19:30");
  const [reason, setReason] = useState("");
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [attachmentData, setAttachmentData] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const reqCacheUrl = "/api/requests?scope=mine";
  const initialReqCached = getCached<{ requests?: HrRequestRecord[] }>(reqCacheUrl);
  const [requests, setRequests] = useState<HrRequestRecord[]>(
    () => initialReqCached?.requests || []
  );
  const [historyFilter, setHistoryFilter] = useState<string>("all");
  const [loading, setLoading] = useState(() => !initialReqCached);
  const [previewAttachment, setPreviewAttachment] = useState<{
    name: string;
    data: string;
  } | null>(null);
  const [loadingAttachment, setLoadingAttachment] = useState(false);

  // Yearly Public & Religious Holidays state
  const defaultHolidayYear = Number(today.slice(0, 4)) || 2026;
  const [holidayYear, setHolidayYear] = useState<number>(defaultHolidayYear);
  const holidayCacheUrl = `/api/holidays?year=${holidayYear}`;
  const initialHolidayCached = getCached<{
    holidays?: PublicHolidayRecord[];
    availableYears?: number[];
  }>(holidayCacheUrl);
  const [holidays, setHolidays] = useState<PublicHolidayRecord[]>(
    () => initialHolidayCached?.holidays || []
  );
  const [availableYears, setAvailableYears] = useState<number[]>(
    () => initialHolidayCached?.availableYears || [2025, 2026, 2027, 2028]
  );
  const [loadingHolidays, setLoadingHolidays] = useState(
    () => !initialHolidayCached
  );
  const [holidayFilter, setHolidayFilter] = useState<"all" | "religious">(
    "all"
  );
  const [showAddHoliday, setShowAddHoliday] = useState(false);
  const [newHolidayDate, setNewHolidayDate] = useState(`${defaultHolidayYear}-01-01`);
  const [newHolidayName, setNewHolidayName] = useState("");
  const [newHolidayReligion, setNewHolidayReligion] = useState("Islam");
  const [savingHoliday, setSavingHoliday] = useState(false);
  const [holidayError, setHolidayError] = useState<string | null>(null);

  const applyDefaultsForType = useCallback((nextType: RequestType) => {
    setRequestType(nextType);
    setSubCategory(CATEGORIES_BY_TYPE[nextType][0]);
    if (nextType === "izin_pulang_cepat") {
      setRequestedTime("15:00");
      setEndTime("");
    } else if (nextType === "izin_datang_terlambat") {
      setRequestedTime("09:30");
      setEndTime("");
    } else if (nextType === "lembur") {
      setRequestedTime("17:30");
      setEndTime("20:00");
    } else if (nextType === "koreksi_absensi") {
      setRequestedTime("08:00");
      setEndTime("17:00");
    }
  }, []);

  useEffect(() => {
    applyDefaultsForType(initialType);
  }, [initialType, applyDefaultsForType]);

  function handleRequestTypeChange(nextType: RequestType) {
    applyDefaultsForType(nextType);
    setFeedback(null);
  }

  const loadRequests = useCallback(async (force = false) => {
    const cached = !force
      ? getCached<{ requests?: HrRequestRecord[] }>(reqCacheUrl)
      : null;
    if (cached?.requests) {
      setRequests(cached.requests);
      setLoading(false);
    } else if (!force) {
      setLoading(true);
    }
    try {
      const data = await fetchWithCache<{ requests?: HrRequestRecord[] }>(
        reqCacheUrl,
        { force }
      );
      if (data?.requests) {
        setRequests(data.requests);
      }
    } finally {
      setLoading(false);
    }
  }, [reqCacheUrl]);

  async function openAttachmentPreview(req: HrRequestRecord) {
    if (req.attachment_data && req.attachment_name) {
      setPreviewAttachment({
        name: req.attachment_name,
        data: req.attachment_data,
      });
      return;
    }
    setLoadingAttachment(true);
    try {
      const res = await fetch(`/api/requests/${req.id}`);
      if (res.ok) {
        const data = await res.json();
        if (data.attachment_data) {
          setPreviewAttachment({
            name: data.attachment_name || req.attachment_name || "Attachment",
            data: data.attachment_data,
          });
        }
      }
    } finally {
      setLoadingAttachment(false);
    }
  }

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const loadHolidays = useCallback(
    async (targetYear: number, force = false) => {
      const url = `/api/holidays?year=${targetYear}`;
      const cached = !force
        ? getCached<{
            holidays?: PublicHolidayRecord[];
            availableYears?: number[];
          }>(url)
        : null;
      if (cached?.holidays) {
        setHolidays(cached.holidays);
        if (cached.availableYears?.length) {
          setAvailableYears(cached.availableYears);
        }
        setLoadingHolidays(false);
      } else if (!force) {
        setLoadingHolidays(true);
      }
      try {
        const data = await fetchWithCache<{
          holidays?: PublicHolidayRecord[];
          availableYears?: number[];
        }>(url, { force });
        if (data?.holidays) {
          setHolidays(data.holidays);
        }
        if (data?.availableYears?.length) {
          setAvailableYears(data.availableYears);
        }
      } finally {
        setLoadingHolidays(false);
      }
    },
    []
  );

  useEffect(() => {
    loadHolidays(holidayYear);
  }, [holidayYear, loadHolidays]);

  function handleUseHolidayForLeave(h: PublicHolidayRecord) {
    setRequestType("cuti");
    setSubCategory("Religious Holiday Leave");
    setStartDate(h.holiday_date);
    setEndDate(h.holiday_date);
    setReason(
      h.is_religious
        ? `Religious holiday leave for ${h.name} (${h.religion})`
        : `Public holiday leave for ${h.name}`
    );
    setFeedback({
      type: "success",
      text: `Pre-filled Religious Holiday Leave for ${h.name} (${formatDateID(h.holiday_date)}). Review and click Submit.`,
    });
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  async function handleAddHoliday(e: React.FormEvent) {
    e.preventDefault();
    setHolidayError(null);
    if (!newHolidayDate || !newHolidayName.trim()) {
      setHolidayError("Please provide both date and holiday name.");
      return;
    }
    setSavingHoliday(true);
    try {
      const res = await fetch("/api/holidays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          holiday_date: newHolidayDate,
          name: newHolidayName.trim(),
          religion: newHolidayReligion,
          is_religious: newHolidayReligion !== "National",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setHolidayError(data.error || "Failed to save holiday.");
        return;
      }
      const addedYear = Number(newHolidayDate.slice(0, 4)) || holidayYear;
      invalidateCache("/api/holidays");
      setNewHolidayName("");
      setShowAddHoliday(false);
      if (addedYear !== holidayYear) {
        setHolidayYear(addedYear);
      } else {
        await loadHolidays(holidayYear, true);
      }
    } finally {
      setSavingHoliday(false);
    }
  }

  async function handleDeleteHoliday(id: number) {
    if (!confirm("Remove this public holiday from the calendar?")) return;
    const res = await fetch(`/api/holidays?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      invalidateCache("/api/holidays");
      await loadHolidays(holidayYear, true);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setFeedback({
        type: "error",
        text: "Maximum attachment size is 10 MB.",
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = String(reader.result);

      // Auto-optimize large images (>1.2 MB) so up to 10 MB photos upload reliably & quickly
      if (file.type.startsWith("image/") && file.size > 1.2 * 1024 * 1024) {
        const img = new Image();
        img.onload = () => {
          const maxDim = 1920;
          let width = img.width;
          let height = img.height;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            const optimized = canvas.toDataURL("image/jpeg", 0.82);
            setAttachmentName(file.name);
            setAttachmentData(optimized);
            setFeedback(null);
            return;
          }
          setAttachmentName(file.name);
          setAttachmentData(rawDataUrl);
          setFeedback(null);
        };
        img.onerror = () => {
          setAttachmentName(file.name);
          setAttachmentData(rawDataUrl);
          setFeedback(null);
        };
        img.src = rawDataUrl;
        return;
      }

      setAttachmentName(file.name);
      setAttachmentData(rawDataUrl);
      setFeedback(null);
    };
    reader.readAsDataURL(file);
  }

  const isMultiDay = requestType === "cuti" || requestType === "sakit";
  const isTimePermission =
    requestType === "izin_pulang_cepat" ||
    requestType === "izin_datang_terlambat";
  const isOvertime = requestType === "lembur";
  const isCorrection = requestType === "koreksi_absensi";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request_type: requestType,
          sub_category: subCategory,
          start_date: startDate,
          end_date: isMultiDay ? endDate : startDate,
          requested_time: isMultiDay ? null : requestedTime || null,
          end_time: isOvertime || isCorrection ? endTime || null : null,
          reason,
          attachment_name: attachmentName,
          attachment_data: attachmentData,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Failed to submit request.",
        });
        return;
      }

      setFeedback({
        type: "success",
        text: data.message || "Request submitted successfully to HR.",
      });
      setReason("");
      setAttachmentName(null);
      setAttachmentData(null);
      invalidateCache("/api/requests");
      await loadRequests(true);
      onUpdated();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while submitting request.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel(id: number) {
    try {
      const res = await fetch(`/api/requests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      if (res.ok) {
        invalidateCache("/api/requests");
        await loadRequests(true);
        onUpdated();
      }
    } catch {
      // ignore
    }
  }

  const calculatedDays = isMultiDay
    ? calculateInclusiveDays(startDate, endDate)
    : 1;
  const calculatedHours = isOvertime
    ? computeHours(requestedTime, endTime)
    : 0;
  const remainingAnnualLeave = Math.max(
    0,
    user.annual_leave_quota - user.annual_leave_used
  );

  const selectedMeta =
    LEAVE_TYPE_OPTIONS.find((opt) => opt.value === requestType) ??
    LEAVE_TYPE_OPTIONS[0];
  const categories = CATEGORIES_BY_TYPE[requestType];

  const headerIconConfig: Record<
    RequestType,
    { icon: React.ComponentType<{ className?: string }>; bg: string }
  > = {
    cuti: { icon: Calendar, bg: "bg-indigo-50 text-indigo-600" },
    sakit: { icon: Stethoscope, bg: "bg-rose-50 text-rose-600" },
    izin_pulang_cepat: { icon: Clock, bg: "bg-orange-50 text-orange-600" },
    izin_datang_terlambat: { icon: Clock, bg: "bg-sky-50 text-sky-600" },
    lembur: { icon: Timer, bg: "bg-purple-50 text-purple-600" },
    koreksi_absensi: { icon: FileEdit, bg: "bg-teal-50 text-teal-600" },
  };
  const HeaderIcon = headerIconConfig[requestType].icon;

  const filteredRequests =
    historyFilter === "all"
      ? requests
      : requests.filter((r) => r.request_type === historyFilter);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Unified Request Form Card */}
        <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 sm:p-6">
          <div className="flex items-start gap-3.5 mb-6">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${headerIconConfig[requestType].bg}`}
            >
              <HeaderIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Time Off &amp; Requests
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {selectedMeta.description}
              </p>
            </div>
          </div>

          {feedback && (
            <div
              className={`mb-5 rounded-xl px-4 py-3 text-sm flex items-start gap-2.5 border ${
                feedback.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border-rose-200 text-rose-700"
              }`}
            >
              {feedback.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Leave Type Dropdown + Sub-category Dropdown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Request Type
                </label>
                <select
                  value={requestType}
                  onChange={(e) =>
                    handleRequestTypeChange(e.target.value as RequestType)
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-indigo-300 bg-indigo-50/40 font-semibold text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {LEAVE_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Category
                </label>
                <select
                  value={subCategory}
                  onChange={(e) => setSubCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isMultiDay && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Start Date
                    </label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        if (e.target.value > endDate) {
                          setEndDate(e.target.value);
                        }
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      End Date
                    </label>
                    <input
                      type="date"
                      required
                      min={startDate}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-2.5 flex items-center justify-between text-xs">
                  <span className="text-slate-600 font-medium">
                    Total {REQUEST_TYPE_LABELS[requestType]} Duration
                  </span>
                  <span className="font-bold text-indigo-700 text-sm">
                    {calculatedDays} Day(s)
                  </span>
                </div>
              </>
            )}

            {isTimePermission && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Permission Date
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setEndDate(e.target.value);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    {requestType === "izin_pulang_cepat"
                      ? "Planned Departure Time (WITA)"
                      : "Estimated Arrival Time (WITA)"}
                  </label>
                  <input
                    type="time"
                    required
                    value={requestedTime}
                    onChange={(e) => setRequestedTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            )}

            {isOvertime && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Overtime Date
                    </label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        setEndDate(e.target.value);
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Start Time (WITA)
                    </label>
                    <input
                      type="time"
                      required
                      value={requestedTime}
                      onChange={(e) => setRequestedTime(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      End Time (WITA)
                    </label>
                    <input
                      type="time"
                      required
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
                <div className="rounded-xl bg-purple-50/70 border border-purple-200 px-4 py-2.5 flex items-center justify-between text-xs">
                  <span className="text-purple-800 font-medium">
                    Estimated Overtime Duration
                  </span>
                  <span className="font-bold text-purple-900 text-sm">
                    {calculatedHours} Hour(s)
                  </span>
                </div>
              </>
            )}

            {isCorrection && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Attendance Date
                    </label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        setEndDate(e.target.value);
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Clock-In Time (Optional)
                    </label>
                    <input
                      type="time"
                      value={requestedTime}
                      onChange={(e) => setRequestedTime(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Clock-Out Time (Optional)
                    </label>
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-teal-700 bg-teal-50 border border-teal-200 rounded-xl px-3.5 py-2">
                  Leave one time blank if you only need to correct Clock-In or
                  Clock-Out. Once approved by HR, your attendance record for
                  that date will be updated automatically.
                </p>
              </>
            )}

            {/* Reason */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                {requestType === "sakit"
                  ? "Medical Condition / Notes"
                  : isOvertime
                    ? "Overtime Task Description"
                    : "Reason & Details"}
              </label>
              <textarea
                rows={4}
                required
                minLength={5}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  requestType === "cuti"
                    ? "Describe your leave plan and task handover details..."
                    : requestType === "sakit"
                      ? "Describe your symptoms or doctor's rest recommendation..."
                      : isOvertime
                        ? "Describe the tasks/deliverables worked on during overtime..."
                        : isCorrection
                          ? "Explain what happened (e.g. forgot to clock out after shift ended)..."
                          : requestType === "izin_pulang_cepat"
                            ? "Explain the reason for leaving early and your daily task status..."
                            : "Explain the reason for late arrival and expected arrival time..."
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
              />
            </div>

            {/* Attachment Upload */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                {requestType === "sakit"
                  ? "Medical Certificate / Doctor's Note (Optional, max 10 MB)"
                  : isCorrection
                    ? "Supporting Proof / Screenshot (Optional, max 10 MB)"
                    : "Supporting Document (Optional, max 10 MB)"}
              </label>
              {attachmentName ? (
                <div className="flex items-center justify-between p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Paperclip className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span className="text-xs font-semibold text-indigo-900 truncate">
                      {attachmentName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachmentName(null);
                      setAttachmentData(null);
                    }}
                    className="text-xs font-semibold text-rose-600 hover:text-rose-700 ml-3 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-indigo-400 hover:bg-slate-50 transition cursor-pointer text-center">
                  <Upload className="w-5 h-5 text-slate-400 mb-1.5" />
                  <span className="text-xs font-semibold text-slate-700">
                    Click to upload photo or PDF
                  </span>
                  <span className="text-[11px] text-slate-400 mt-0.5">
                    JPG, PNG, or PDF up to 10 MB
                  </span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold text-sm shadow-sm inline-flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {submitting
                ? "Submitting Request..."
                : `Submit ${REQUEST_TYPE_LABELS[requestType]}`}
            </button>
            <p className="text-[11px] text-center text-slate-500">
              2-Stage Approval: <strong>1. Direct Manager</strong>{" "}
              {user.manager_name ? `(${user.manager_name})` : ""} →{" "}
              <strong>2. HR Admin (Final)</strong>
            </p>
          </form>
        </div>

        {/* Right Quota & Guidance Card */}
        <div className="xl:col-span-5 space-y-6">
          <div className="bg-[#132622] border border-[#223d37] rounded-xl p-6 text-[#f4f1ea]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#a7bcb6]">
              Annual Leave Balance
            </p>
            <div className="mt-3 flex items-baseline gap-2.5">
              <span className="font-display text-4xl font-medium tabular-nums text-[#faf8f3]">
                {remainingAnnualLeave}
              </span>
              <span className="text-xs text-[#b9cbc5] tabular-nums">
                day(s) remaining of {user.annual_leave_quota} days
              </span>
            </div>
            <div className="mt-4 h-1.5 w-full rounded-full bg-white/12 overflow-hidden">
              <div
                className="h-full bg-[#c7a76c] rounded-full transition-all"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round(
                      (user.annual_leave_used /
                        Math.max(1, user.annual_leave_quota)) *
                        100
                    )
                  )}%`,
                }}
              />
            </div>
            <p className="text-xs text-[#a7bcb6] mt-3 tabular-nums">
              Used this year:{" "}
              <strong className="font-mono text-[#faf8f3]">
                {user.annual_leave_used} day(s)
              </strong>
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-3">
              <ClipboardList className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-900">
                {REQUEST_TYPE_LABELS[requestType]} Policy
              </h3>
            </div>
            {requestType === "cuti" && (
              <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                <li>
                  • Annual leave should ideally be requested at least{" "}
                  <strong>3 working days</strong> in advance.
                </li>
                <li>
                  • Requires 2 approvals: <strong>Direct Manager</strong> first,
                  then <strong>HR Admin</strong>. Annual leave quota is only
                  deducted after final HR approval.
                </li>
                <li>
                  • <strong>Religious Holiday Leave</strong>, marriage,
                  maternity, and bereavement leave do not deduct from your
                  annual leave balance.
                </li>
                <li>
                  • Click <strong>Use Date</strong> on any holiday in the{" "}
                  <strong>Public &amp; Religious Holidays</strong> calendar
                  below to pre-fill your leave request automatically.
                </li>
              </ul>
            )}
            {requestType === "sakit" && (
              <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                <li>
                  • Sick leave lasting <strong>more than 1 day</strong> should
                  include a medical certificate / doctor&apos;s note.
                </li>
                <li>
                  • Sick leave does not deduct from your annual leave balance.
                </li>
              </ul>
            )}
            {requestType === "izin_pulang_cepat" && (
              <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                <li>
                  • Submit your request before leaving the office and coordinate
                  priority tasks with your team.
                </li>
                <li>
                  • Remember to still record your <strong>Clock Out</strong> on
                  the Online Attendance page when departing.
                </li>
              </ul>
            )}
            {requestType === "izin_datang_terlambat" && (
              <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                <li>
                  • Notify HR as early as possible with your estimated arrival
                  time.
                </li>
                <li>
                  • Remember to still record your <strong>Clock In</strong> on
                  the Online Attendance page upon arrival.
                </li>
              </ul>
            )}
            {requestType === "lembur" && (
              <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                <li>
                  • Submit overtime requests based on operational needs or
                  supervisor approval.
                </li>
                <li>
                  • Approved overtime hours are automatically included in your
                  monthly payroll calculation.
                </li>
              </ul>
            )}
            {requestType === "koreksi_absensi" && (
              <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                <li>
                  • Use this form if you missed a clock-in/out punch or had a
                  device/GPS issue.
                </li>
                <li>
                  • Requires Direct Manager + HR Admin approval. Upon final HR
                  approval, your attendance log for that date will be{" "}
                  <strong>automatically updated</strong>.
                </li>
              </ul>
            )}
          </div>

          {/* Public & Religious Holidays Calendar (Dynamic Yearly Dates) */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200/70 flex items-center justify-center text-amber-600 shrink-0">
                    <CalendarDays className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Public &amp; Religious Holidays
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Annual shifting calendar ({holidayYear})
                    </p>
                  </div>
                </div>
                {user.role === "hrd" && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddHoliday((prev) => !prev);
                      setNewHolidayDate(`${holidayYear}-01-01`);
                      setHolidayError(null);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {showAddHoliday ? "Close" : "Add"}
                  </button>
                )}
              </div>

              {/* Year switcher & Religious filter */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {availableYears.map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => setHolidayYear(yr)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        holidayYear === yr
                          ? "bg-indigo-600 text-white shadow-xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {yr}
                    </button>
                  ))}
                </div>
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setHolidayFilter("all")}
                    className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                      holidayFilter === "all"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setHolidayFilter("religious")}
                    className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                      holidayFilter === "religious"
                        ? "bg-white text-amber-700 shadow-xs"
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    Religious
                  </button>
                </div>
              </div>

              {/* HR Admin Inline Add Holiday Form */}
              {user.role === "hrd" && showAddHoliday && (
                <form
                  onSubmit={handleAddHoliday}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
                >
                  <p className="text-[11px] font-bold text-slate-700">
                    Add Yearly Public / Religious Holiday
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      required
                      value={newHolidayDate}
                      onChange={(e) => setNewHolidayDate(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <select
                      value={newHolidayReligion}
                      onChange={(e) => setNewHolidayReligion(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {RELIGION_OPTIONS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    required
                    value={newHolidayName}
                    onChange={(e) => setNewHolidayName(e.target.value)}
                    placeholder="Holiday name (e.g. Hari Raya Galungan)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  {holidayError && (
                    <p className="text-[11px] text-rose-600 font-medium">
                      {holidayError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={savingHoliday}
                    className="w-full py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-xs font-bold transition cursor-pointer"
                  >
                    {savingHoliday ? "Saving..." : "Save Holiday"}
                  </button>
                </form>
              )}
            </div>

            <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100">
              {loadingHolidays ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  Loading {holidayYear} holidays...
                </div>
              ) : (
                (() => {
                  const visibleHolidays = holidays.filter((h) =>
                    holidayFilter === "religious" ? h.is_religious : true
                  );
                  if (visibleHolidays.length === 0) {
                    return (
                      <div className="p-6 text-center text-xs text-slate-400">
                        No holidays recorded for {holidayYear}.
                      </div>
                    );
                  }
                  return visibleHolidays.map((h) => {
                    const isPast = h.holiday_date < today;
                    const badgeStyle =
                      RELIGION_BADGE_STYLES[h.religion] ||
                      RELIGION_BADGE_STYLES.National;
                    return (
                      <div
                        key={h.id}
                        className={`px-4 py-3 flex items-start justify-between gap-2.5 hover:bg-slate-50/80 transition ${
                          isPast ? "opacity-65" : ""
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-bold text-indigo-700">
                              {formatDateID(h.holiday_date)}
                            </span>
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-bold ${badgeStyle}`}
                            >
                              {h.religion}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-slate-800 mt-0.5 leading-snug">
                            {h.name}
                          </p>
                          {h.note && (
                            <p className="text-[10px] text-slate-500 mt-0.5">
                              {h.note}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0 pt-0.5">
                          <button
                            type="button"
                            onClick={() => handleUseHolidayForLeave(h)}
                            title="Pre-fill Religious Holiday Leave for this date"
                            className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200/80 text-amber-800 text-[10px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3" />
                            Use Date
                          </button>
                          {user.role === "hrd" && (
                            <button
                              type="button"
                              onClick={() => handleDeleteHoliday(h.id)}
                              title="Delete holiday"
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  });
                })()
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Unified History List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              My Request History
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Track all leave, sick, permission, overtime, and correction
              requests
            </p>
          </div>
          <select
            value={historyFilter}
            onChange={(e) => setHistoryFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">All Types</option>
            {LEAVE_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                <th className="py-3 px-5">Type &amp; Category</th>
                <th className="py-3 px-4">Date / Time</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Approval Notes</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Loading request history...
                  </td>
                </tr>
              ) : filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No requests found.
                  </td>
                </tr>
              ) : (
                filteredRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3.5 px-5">
                      <RequestTypeBadge type={req.request_type} />
                      {req.sub_category && (
                        <p className="text-xs font-medium text-slate-600 mt-1">
                          {req.sub_category}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-700">
                      <p className="font-semibold text-slate-900">
                        {formatDateID(req.start_date)}
                        {req.end_date !== req.start_date
                          ? ` – ${formatDateID(req.end_date)}`
                          : ""}
                      </p>
                      <p className="text-slate-500 mt-0.5">
                        {req.request_type === "lembur"
                          ? `${req.requested_time} – ${req.end_time} WITA (${req.duration_hours ?? 0} hrs)`
                          : req.request_type === "koreksi_absensi"
                            ? `${req.requested_time ? `In ${req.requested_time}` : ""}${req.requested_time && req.end_time ? " • " : ""}${req.end_time ? `Out ${req.end_time}` : ""} WITA`
                            : req.requested_time
                              ? `At ${req.requested_time} WITA`
                              : `${req.total_days} day(s)`}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <p className="text-xs text-slate-700 line-clamp-2">
                        {req.reason}
                      </p>
                      {(req.has_attachment || req.attachment_data) &&
                        req.attachment_name && (
                          <button
                            type="button"
                            disabled={loadingAttachment}
                            onClick={() => openAttachmentPreview(req)}
                            className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer"
                          >
                            <FileText className="w-3 h-3" />
                            {req.attachment_name}
                          </button>
                        )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <RequestStatusBadge status={req.status} />
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs space-y-1">
                      {req.manager_status === "approved" && (
                        <p className="text-[11px] text-emerald-700">
                          <strong>1. Mgr:</strong>{" "}
                          {req.manager_reviewer_name || "Approved"}
                          {req.manager_note ? ` — "${req.manager_note}"` : ""}
                        </p>
                      )}
                      {req.manager_status === "rejected" && (
                        <p className="text-[11px] text-rose-700">
                          <strong>1. Mgr Rejected:</strong>{" "}
                          {req.manager_reviewer_name || "Manager"}
                          {req.manager_note ? ` — "${req.manager_note}"` : ""}
                        </p>
                      )}
                      {req.manager_status === "skipped" && (
                        <p className="text-[11px] text-slate-400">
                          1. Direct to HR
                        </p>
                      )}
                      {req.reviewer_name || req.review_note ? (
                        <p className="text-[11px] text-slate-700">
                          <strong>2. HR:</strong>{" "}
                          {req.reviewer_name || "HR Admin"}
                          {req.review_note ? ` — "${req.review_note}"` : ""}
                        </p>
                      ) : req.manager_status !== "approved" &&
                        req.manager_status !== "rejected" &&
                        req.manager_status !== "skipped" ? (
                        <span className="text-slate-400">
                          Waiting Step 1 (Manager)
                        </span>
                      ) : req.status === "pending_hr" ? (
                        <p className="text-[11px] text-sky-700">
                          2. HR: Awaiting final review
                        </p>
                      ) : null}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {req.status === "pending" ||
                      req.status === "pending_manager" ||
                      req.status === "pending_hr" ? (
                        <button
                          type="button"
                          onClick={() => handleCancel(req.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 px-2.5 py-1 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Cancel
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Closed</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Attachment Preview Modal */}
      {previewAttachment && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <p className="font-bold text-sm text-slate-900 truncate">
                Attachment: {previewAttachment.name}
              </p>
              <button
                type="button"
                onClick={() => setPreviewAttachment(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 flex flex-col items-center justify-center bg-slate-50 max-h-[75vh] overflow-auto">
              {previewAttachment.data.startsWith("data:image/") ? (
                <img
                  src={previewAttachment.data}
                  alt={previewAttachment.name}
                  className="max-w-full max-h-[60vh] rounded-xl border border-slate-200"
                />
              ) : (
                <div className="text-center py-8">
                  <FileText className="w-12 h-12 text-indigo-500 mx-auto mb-3" />
                  <p className="text-sm font-semibold text-slate-800 mb-3">
                    {previewAttachment.name}
                  </p>
                  <a
                    href={previewAttachment.data}
                    download={previewAttachment.name}
                    className="inline-flex items-center gap-2 bg-indigo-600 text-white text-xs font-bold px-4 py-2.5 rounded-xl hover:bg-indigo-700"
                  >
                    Download Attachment
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
