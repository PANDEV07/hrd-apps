"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileEdit,
  FileText,
  Paperclip,
  Send,
  Stethoscope,
  Timer,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { HrRequestRecord, RequestType, UserProfile } from "@/lib/types";
import { REQUEST_TYPE_LABELS } from "@/lib/types";
import {
  calculateInclusiveDays,
  formatDateID,
  getJakartaDateString,
  timeToMinutes,
} from "@/lib/time";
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
    label: "Pengajuan Cuti",
    description: "Cuti tahunan, menikah, melahirkan, atau keperluan penting",
  },
  {
    value: "sakit",
    label: "Pengajuan Sakit",
    description: "Izin tidak masuk karena sakit (dengan lampiran surat dokter)",
  },
  {
    value: "izin_pulang_cepat",
    label: "Izin Pulang Cepat",
    description: "Meninggalkan kantor sebelum jam pulang standar",
  },
  {
    value: "izin_datang_terlambat",
    label: "Izin Datang Terlambat",
    description: "Tiba di kantor melewati jam masuk standar",
  },
  {
    value: "lembur",
    label: "Pengajuan Lembur (Overtime)",
    description: "Ajukan jam kerja lembur di luar jam kerja normal",
  },
  {
    value: "koreksi_absensi",
    label: "Koreksi Absensi",
    description:
      "Perbaiki jam masuk/pulang karena lupa absen atau kendala perangkat/GPS",
  },
];

const CATEGORIES_BY_TYPE: Record<RequestType, string[]> = {
  cuti: [
    "Cuti Tahunan",
    "Cuti Keperluan Penting",
    "Cuti Menikah",
    "Cuti Melahirkan",
    "Cuti Duka",
  ],
  sakit: ["Rawat Jalan", "Rawat Inap", "Istirahat Anjuran Dokter"],
  izin_pulang_cepat: [
    "Keperluan Medis",
    "Urusan Keluarga",
    "Keperluan Pribadi Mendesak",
    "Tugas / Dinas Luar",
  ],
  izin_datang_terlambat: [
    "Kendala Transportasi",
    "Keperluan Medis",
    "Urusan Keluarga",
    "Keperluan Pribadi Mendesak",
    "Tugas / Dinas Luar",
  ],
  lembur: [
    "Lembur Hari Kerja",
    "Lembur Akhir Pekan / Libur",
    "Proyek / Deadline Mendesak",
    "Maintenance / Operasional Khusus",
  ],
  koreksi_absensi: [
    "Lupa Absen Pulang",
    "Lupa Absen Masuk",
    "Lupa Absen Masuk & Pulang",
    "Kendala GPS / Sinyal",
    "Kendala Aplikasi / Perangkat",
  ],
};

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

  const [requests, setRequests] = useState<HrRequestRecord[]>([]);
  const [historyFilter, setHistoryFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [previewAttachment, setPreviewAttachment] = useState<{
    name: string;
    data: string;
  } | null>(null);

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

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/requests?scope=mine");
      if (res.ok) {
        const data = await res.json();
        setRequests(data.requests || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setFeedback({
        type: "error",
        text: "Ukuran lampiran maksimal 2 MB.",
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAttachmentName(file.name);
      setAttachmentData(String(reader.result));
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
          text: data.error || "Gagal mengirim pengajuan.",
        });
        return;
      }

      setFeedback({
        type: "success",
        text: data.message || "Pengajuan berhasil dikirim ke HRD.",
      });
      setReason("");
      setAttachmentName(null);
      setAttachmentData(null);
      await loadRequests();
      onUpdated();
    } catch {
      setFeedback({
        type: "error",
        text: "Terjadi kesalahan jaringan saat mengirim pengajuan.",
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
        await loadRequests();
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
        {/* Unified Leave / Overtime / Correction Form Card */}
        <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
          <div className="flex items-start gap-3.5 mb-6">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${headerIconConfig[requestType].bg}`}
            >
              <HeaderIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Form Permintaan Leave, Lembur &amp; Koreksi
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
                  Tipe Permintaan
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
                  Kategori Detail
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

            {/* Dynamic Date / Time Inputs based on Type */}
            {isMultiDay && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Tanggal Mulai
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
                      Tanggal Selesai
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
                    Total Durasi {REQUEST_TYPE_LABELS[requestType]}
                  </span>
                  <span className="font-bold text-indigo-700 text-sm">
                    {calculatedDays} Hari
                  </span>
                </div>
              </>
            )}

            {isTimePermission && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Tanggal Izin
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
                      ? "Jam Rencana Pulang (WIB)"
                      : "Perkiraan Jam Kedatangan (WIB)"}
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
                      Tanggal Lembur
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
                      Jam Mulai (WIB)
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
                      Jam Selesai (WIB)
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
                    Estimasi Durasi Lembur
                  </span>
                  <span className="font-bold text-purple-900 text-sm">
                    {calculatedHours} Jam
                  </span>
                </div>
              </>
            )}

            {isCorrection && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Tanggal Absensi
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
                      Jam Masuk (Opsional)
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
                      Jam Pulang (Opsional)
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
                  Kosongkan salah satu jam jika hanya ingin mengoreksi Jam Masuk
                  atau Jam Pulang saja. Setelah disetujui HRD, data absensi Anda
                  pada tanggal tersebut akan otomatis diperbarui.
                </p>
              </>
            )}

            {/* Reason */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                {requestType === "sakit"
                  ? "Keterangan Keluhan / Kondisi Kesehatan"
                  : isOvertime
                    ? "Rincian Pekerjaan Lembur"
                    : "Alasan & Keterangan Lengkap"}
              </label>
              <textarea
                rows={4}
                required
                minLength={5}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  requestType === "cuti"
                    ? "Jelaskan rencana cuti dan informasi delegasi/handover pekerjaan..."
                    : requestType === "sakit"
                      ? "Jelaskan keluhan kesehatan atau saran istirahat dari dokter..."
                      : isOvertime
                        ? "Jelaskan pekerjaan / target yang dikerjakan saat lembur..."
                        : isCorrection
                          ? "Jelaskan kendala yang terjadi (mis. lupa klik absen pulang setelah shift selesai)..."
                          : requestType === "izin_pulang_cepat"
                            ? "Jelaskan keperluan pulang lebih awal dan status pekerjaan hari ini..."
                            : "Jelaskan alasan datang terlambat dan estimasi waktu tiba..."
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
              />
            </div>

            {/* Attachment Upload */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                {requestType === "sakit"
                  ? "Lampiran Surat Keterangan Dokter (Opsional, maks. 2 MB)"
                  : isCorrection
                    ? "Bukti Pendukung / Screenshot (Opsional, maks. 2 MB)"
                    : "Dokumen Pendukung (Opsional, maks. 2 MB)"}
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
                    Hapus
                  </button>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-indigo-400 hover:bg-slate-50 transition cursor-pointer text-center">
                  <Upload className="w-5 h-5 text-slate-400 mb-1.5" />
                  <span className="text-xs font-semibold text-slate-700">
                    Klik untuk unggah foto / PDF
                  </span>
                  <span className="text-[11px] text-slate-400 mt-0.5">
                    Format JPG, PNG, atau PDF hingga 2 MB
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
                ? "Mengirim Pengajuan..."
                : `Kirim ${REQUEST_TYPE_LABELS[requestType]} ke HRD`}
            </button>
          </form>
        </div>

        {/* Right Quota & Guidance Card */}
        <div className="xl:col-span-5 space-y-6">
          <div className="bg-gradient-to-br from-indigo-600 to-blue-700 rounded-2xl p-6 text-white shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-100">
              Saldo Cuti Tahunan Anda
            </p>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-4xl font-extrabold">
                {remainingAnnualLeave}
              </span>
              <span className="text-sm text-indigo-100">
                hari tersisa dari {user.annual_leave_quota} hari
              </span>
            </div>
            <div className="mt-4 h-2.5 w-full rounded-full bg-white/20 overflow-hidden">
              <div
                className="h-full bg-white rounded-full transition-all"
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
            <p className="text-xs text-indigo-100 mt-2.5">
              Terpakai tahun ini: <strong>{user.annual_leave_used} hari</strong>
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-3">
              <ClipboardList className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Ketentuan {REQUEST_TYPE_LABELS[requestType]}
              </h3>
            </div>
            {requestType === "cuti" && (
              <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                <li>
                  • Pengajuan cuti tahunan disarankan diajukan minimal{" "}
                  <strong>3 hari kerja</strong> sebelumnya.
                </li>
                <li>
                  • Kuota cuti tahunan otomatis berkurang hanya saat HRD
                  menyetujui pengajuan.
                </li>
                <li>
                  • Cuti melahirkan, menikah, dan duka tidak mengurangi kuota
                  cuti tahunan.
                </li>
              </ul>
            )}
            {requestType === "sakit" && (
              <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                <li>
                  • Pengajuan sakit untuk durasi{" "}
                  <strong>lebih dari 1 hari</strong> disarankan melampirkan
                  Surat Keterangan Dokter.
                </li>
                <li>
                  • Pengajuan sakit tidak mengurangi saldo cuti tahunan Anda.
                </li>
              </ul>
            )}
            {requestType === "izin_pulang_cepat" && (
              <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                <li>
                  • Ajukan izin pulang cepat sebelum meninggalkan kantor dan
                  pastikan tugas prioritas telah terkoordinasi.
                </li>
                <li>
                  • Tetap lakukan <strong>Absen Pulang</strong> pada menu
                  Absensi Online saat meninggalkan kantor.
                </li>
              </ul>
            )}
            {requestType === "izin_datang_terlambat" && (
              <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                <li>
                  • Kirim form izin seawal mungkin beserta perkiraan jam tiba
                  agar tim mengetahui jadwal Anda.
                </li>
                <li>
                  • Tetap lakukan <strong>Absen Masuk</strong> pada menu Absensi
                  Online setibanya di kantor.
                </li>
              </ul>
            )}
            {requestType === "lembur" && (
              <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                <li>
                  • Ajukan lembur sesuai instruksi atau persetujuan atasan /
                  kebutuhan operasional.
                </li>
                <li>
                  • Tuliskan rincian pekerjaan yang diselesaikan agar HRD dapat
                  memverifikasi durasi lembur dengan cepat.
                </li>
              </ul>
            )}
            {requestType === "koreksi_absensi" && (
              <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                <li>
                  • Gunakan form ini apabila Anda lupa absen masuk/pulang atau
                  mengalami kendala teknis.
                </li>
                <li>
                  • Saat HRD menyetujui pengajuan, sistem akan{" "}
                  <strong>otomatis memperbarui catatan absensi</strong> pada
                  tanggal yang diajukan.
                </li>
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Unified History List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Riwayat Permintaan Leave, Lembur &amp; Koreksi
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pantau seluruh pengajuan cuti, sakit, izin, lembur, dan koreksi
              absensi Anda
            </p>
          </div>
          <select
            value={historyFilter}
            onChange={(e) => setHistoryFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">Semua Tipe</option>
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
                <th className="py-3 px-5">Tipe &amp; Kategori</th>
                <th className="py-3 px-4">Tanggal / Jam</th>
                <th className="py-3 px-4">Alasan</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Catatan HRD</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Memuat riwayat pengajuan...
                  </td>
                </tr>
              ) : filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Belum ada pengajuan yang tercatat.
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
                          ? `${req.requested_time} – ${req.end_time} WIB (${req.duration_hours ?? 0} jam)`
                          : req.request_type === "koreksi_absensi"
                            ? `${req.requested_time ? `Masuk ${req.requested_time}` : ""}${req.requested_time && req.end_time ? " • " : ""}${req.end_time ? `Pulang ${req.end_time}` : ""} WIB`
                            : req.requested_time
                              ? `Pukul ${req.requested_time} WIB`
                              : `${req.total_days} hari`}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <p className="text-xs text-slate-700 line-clamp-2">
                        {req.reason}
                      </p>
                      {req.attachment_data && req.attachment_name && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewAttachment({
                              name: req.attachment_name!,
                              data: req.attachment_data!,
                            })
                          }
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
                    <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs">
                      {req.review_note ? (
                        <>
                          <p>{req.review_note}</p>
                          {req.reviewer_name && (
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              — {req.reviewer_name}
                            </p>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {req.status === "pending" ? (
                        <button
                          type="button"
                          onClick={() => handleCancel(req.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 px-2.5 py-1 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Batalkan
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Selesai</span>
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
                Lampiran: {previewAttachment.name}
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
                    Unduh Lampiran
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
