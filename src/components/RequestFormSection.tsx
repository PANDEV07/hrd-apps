"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Paperclip,
  Send,
  Stethoscope,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { HrRequestRecord, RequestType, UserProfile } from "@/lib/types";
import {
  calculateInclusiveDays,
  formatDateID,
  getJakartaDateString,
} from "@/lib/time";
import { RequestStatusBadge, RequestTypeBadge } from "./StatusBadge";

interface RequestFormSectionProps {
  mode: "cuti" | "sakit" | "izin";
  user: UserProfile;
  onUpdated: () => void;
}

const CUTI_CATEGORIES = [
  "Cuti Tahunan",
  "Cuti Keperluan Penting",
  "Cuti Menikah",
  "Cuti Melahirkan",
  "Cuti Duka",
];

const SAKIT_CATEGORIES = [
  "Rawat Jalan",
  "Rawat Inap",
  "Istirahat Anjuran Dokter",
];

const IZIN_CATEGORIES = [
  "Keperluan Medis",
  "Urusan Keluarga",
  "Kendala Transportasi",
  "Keperluan Pribadi Mendesak",
  "Tugas / Dinas Luar",
];

export function RequestFormSection({
  mode,
  user,
  onUpdated,
}: RequestFormSectionProps) {
  const today = getJakartaDateString();

  const [izinSubType, setIzinSubType] = useState<
    "izin_pulang_cepat" | "izin_datang_terlambat"
  >("izin_pulang_cepat");
  const [subCategory, setSubCategory] = useState(
    mode === "cuti"
      ? CUTI_CATEGORIES[0]
      : mode === "sakit"
        ? SAKIT_CATEGORIES[0]
        : IZIN_CATEGORIES[0]
  );
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [requestedTime, setRequestedTime] = useState("15:00");
  const [reason, setReason] = useState("");
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [attachmentData, setAttachmentData] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [requests, setRequests] = useState<HrRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewAttachment, setPreviewAttachment] = useState<{
    name: string;
    data: string;
  } | null>(null);

  // Reset form defaults when mode switches
  useEffect(() => {
    setSubCategory(
      mode === "cuti"
        ? CUTI_CATEGORIES[0]
        : mode === "sakit"
          ? SAKIT_CATEGORIES[0]
          : IZIN_CATEGORIES[0]
    );
    setRequestedTime(izinSubType === "izin_pulang_cepat" ? "15:00" : "09:30");
    setFeedback(null);
  }, [mode, izinSubType]);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/requests?scope=mine");
      if (res.ok) {
        const data = await res.json();
        const all: HrRequestRecord[] = data.requests || [];
        const filtered = all.filter((r) => {
          if (mode === "cuti") return r.request_type === "cuti";
          if (mode === "sakit") return r.request_type === "sakit";
          return (
            r.request_type === "izin_pulang_cepat" ||
            r.request_type === "izin_datang_terlambat"
          );
        });
        setRequests(filtered);
      }
    } finally {
      setLoading(false);
    }
  }, [mode]);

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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    const requestType: RequestType = mode === "izin" ? izinSubType : mode;

    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request_type: requestType,
          sub_category: subCategory,
          start_date: startDate,
          end_date: mode === "izin" ? startDate : endDate,
          requested_time: mode === "izin" ? requestedTime : null,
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

  const calculatedDays =
    mode === "izin" ? 1 : calculateInclusiveDays(startDate, endDate);
  const remainingAnnualLeave = Math.max(
    0,
    user.annual_leave_quota - user.annual_leave_used
  );

  const headerConfig = {
    cuti: {
      title: "Form Pengajuan Cuti",
      subtitle:
        "Ajukan cuti tahunan atau cuti khusus. Kuota cuti tahunan akan otomatis berkurang setelah disetujui HRD.",
      icon: Calendar,
      accentBg: "bg-indigo-50 text-indigo-600",
    },
    sakit: {
      title: "Form Pengajuan Sakit",
      subtitle:
        "Laporkan ketidakhadiran karena sakit dan unggah surat keterangan dokter (jika ada).",
      icon: Stethoscope,
      accentBg: "bg-rose-50 text-rose-600",
    },
    izin: {
      title: "Form Izin Pulang Cepat & Datang Terlambat",
      subtitle:
        "Ajukan izin perubahan jam kehadiran harian agar tidak dihitung sebagai pelanggaran disiplin.",
      icon: Clock,
      accentBg: "bg-amber-50 text-amber-600",
    },
  }[mode];

  const HeaderIcon = headerConfig.icon;
  const categories =
    mode === "cuti"
      ? CUTI_CATEGORIES
      : mode === "sakit"
        ? SAKIT_CATEGORIES
        : IZIN_CATEGORIES;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Form Card */}
        <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
          <div className="flex items-start gap-3.5 mb-6">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${headerConfig.accentBg}`}
            >
              <HeaderIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {headerConfig.title}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {headerConfig.subtitle}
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
            {/* Toggle for Izin Pulang Cepat vs Datang Terlambat */}
            {mode === "izin" && (
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Pilih Jenis Izin
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIzinSubType("izin_pulang_cepat");
                      setRequestedTime("15:00");
                    }}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                      izinSubType === "izin_pulang_cepat"
                        ? "border-orange-500 bg-orange-50/70 ring-1 ring-orange-500"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <p className="text-sm font-bold text-slate-900">
                      Izin Pulang Cepat
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Meninggalkan kantor sebelum jam pulang resmi
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIzinSubType("izin_datang_terlambat");
                      setRequestedTime("09:30");
                    }}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                      izinSubType === "izin_datang_terlambat"
                        ? "border-sky-500 bg-sky-50/70 ring-1 ring-sky-500"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <p className="text-sm font-bold text-slate-900">
                      Izin Datang Terlambat
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Tiba di kantor melewati jam masuk standar
                    </p>
                  </button>
                </div>
              </div>
            )}

            {/* Category */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Kategori{" "}
                {mode === "cuti"
                  ? "Cuti"
                  : mode === "sakit"
                    ? "Perawatan"
                    : "Keperluan Izin"}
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

            {/* Dates or Date + Time */}
            {mode === "izin" ? (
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
                    {izinSubType === "izin_pulang_cepat"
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
            ) : (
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
            )}

            {mode !== "izin" && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-2.5 flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">
                  Total Durasi Pengajuan
                </span>
                <span className="font-bold text-indigo-700 text-sm">
                  {calculatedDays} Hari
                </span>
              </div>
            )}

            {/* Reason */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                {mode === "sakit"
                  ? "Keterangan Keluhan / Kondisi Kesehatan"
                  : "Alasan & Keterangan Lengkap"}
              </label>
              <textarea
                rows={4}
                required
                minLength={5}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  mode === "cuti"
                    ? "Jelaskan rencana cuti dan informasi delegasi/handover pekerjaan..."
                    : mode === "sakit"
                      ? "Jelaskan keluhan kesehatan atau saran istirahat dari dokter..."
                      : izinSubType === "izin_pulang_cepat"
                        ? "Jelaskan keperluan pulang lebih awal dan status pekerjaan hari ini..."
                        : "Jelaskan alasan datang terlambat dan estimasi waktu tiba..."
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
              />
            </div>

            {/* Attachment Upload */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                {mode === "sakit"
                  ? "Lampiran Surat Keterangan Dokter (Opsional, maks. 2 MB)"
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
              {submitting ? "Mengirim Pengajuan..." : "Kirim Pengajuan ke HRD"}
            </button>
          </form>
        </div>

        {/* Right Guidance & Quota Card */}
        <div className="xl:col-span-5 space-y-6">
          {mode === "cuti" && (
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
          )}

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
            <h3 className="text-sm font-bold text-slate-900 mb-3">
              Panduan &amp; Kebijakan HRD
            </h3>
            {mode === "cuti" && (
              <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                <li>
                  • Pengajuan cuti tahunan disarankan diajukan minimal{" "}
                  <strong>3 hari kerja</strong> sebelumnya.
                </li>
                <li>
                  • Pastikan pekerjaan penting telah di-handover ke rekan tim
                  atau atasan langsung.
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
            {mode === "sakit" && (
              <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                <li>
                  • Pengajuan sakit untuk durasi{" "}
                  <strong>lebih dari 1 hari</strong> wajib melampirkan Surat
                  Keterangan Dokter.
                </li>
                <li>
                  • Pengajuan sakit tidak mengurangi saldo cuti tahunan Anda.
                </li>
                <li>
                  • Anda dapat mengunggah foto surat dokter langsung dari kamera
                  ponsel atau file PDF.
                </li>
              </ul>
            )}
            {mode === "izin" && (
              <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                <li>
                  • <strong>Izin Pulang Cepat</strong>: Ajukan sebelum
                  meninggalkan kantor dan tetap lakukan absen pulang saat
                  berangkat.
                </li>
                <li>
                  • <strong>Izin Datang Terlambat</strong>: Informasikan estimasi
                  waktu kedatangan seawal mungkin agar tim operasional
                  mengetahui jadwal Anda.
                </li>
                <li>
                  • Status persetujuan dari HRD akan tampil langsung di tabel
                  riwayat di bawah.
                </li>
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* History List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100">
          <h3 className="text-base font-bold text-slate-900">
            Riwayat{" "}
            {mode === "cuti"
              ? "Pengajuan Cuti"
              : mode === "sakit"
                ? "Pengajuan Sakit"
                : "Izin Pulang Cepat & Terlambat"}
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                <th className="py-3 px-5">Jenis &amp; Kategori</th>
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
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Belum ada pengajuan yang tercatat.
                  </td>
                </tr>
              ) : (
                requests.map((req) => (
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
                        {req.requested_time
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
