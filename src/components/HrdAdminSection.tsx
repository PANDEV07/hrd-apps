"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileText,
  LocateFixed,
  MapPin,
  Plus,
  Settings,
  Users,
  X,
  XCircle,
  AlertCircle,
} from "lucide-react";
import type {
  AttendanceRecord,
  CompanySettings,
  HrRequestRecord,
  UserProfile,
} from "@/lib/types";
import {
  formatDateID,
  formatTimeWIB,
  getJakartaDateString,
} from "@/lib/time";
import {
  AttendanceStatusBadge,
  RequestStatusBadge,
  RequestTypeBadge,
} from "./StatusBadge";

interface HrdAdminSectionProps {
  settings: CompanySettings | null;
  onUpdated: () => void;
}

export function HrdAdminSection({ settings, onUpdated }: HrdAdminSectionProps) {
  const [activeTab, setActiveTab] = useState<
    "approvals" | "attendance" | "employees"
  >("approvals");

  // Approvals state
  const [requests, setRequests] = useState<HrRequestRecord[]>([]);
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loadingReq, setLoadingReq] = useState(true);
  const [reviewTarget, setReviewTarget] = useState<HrRequestRecord | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [processingId, setProcessingId] = useState<number | null>(null);

  // Attendance recap state
  const [month, setMonth] = useState(() => getJakartaDateString().slice(0, 7));
  const [attendanceList, setAttendanceList] = useState<AttendanceRecord[]>([]);
  const [loadingAtt, setLoadingAtt] = useState(false);
  const [previewAtt, setPreviewAtt] = useState<AttendanceRecord | null>(null);

  // Employees & settings state
  const [employees, setEmployees] = useState<UserProfile[]>([]);
  const [loadingEmp, setLoadingEmp] = useState(false);
  const [showAddEmp, setShowAddEmp] = useState(false);
  const [empForm, setEmpForm] = useState({
    employee_code: "",
    name: "",
    email: "",
    password: "",
    role: "employee",
    department: "",
    position: "",
    annual_leave_quota: 12,
  });

  // Settings form
  const [settingsForm, setSettingsForm] = useState({
    company_name: settings?.company_name || "PT Nusantara Digital Sejahtera",
    office_name: settings?.office_name || "Kantor Pusat Jakarta",
    office_lat: String(settings?.office_lat ?? -6.175392),
    office_lng: String(settings?.office_lng ?? 106.827153),
    office_radius_m: String(settings?.office_radius_m ?? 250),
    work_start_time: settings?.work_start_time || "08:00",
    late_tolerance_minutes: String(settings?.late_tolerance_minutes ?? 15),
    work_end_time: settings?.work_end_time || "17:00",
  });

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (settings) {
      setSettingsForm({
        company_name: settings.company_name,
        office_name: settings.office_name,
        office_lat: String(settings.office_lat),
        office_lng: String(settings.office_lng),
        office_radius_m: String(settings.office_radius_m),
        work_start_time: settings.work_start_time,
        late_tolerance_minutes: String(settings.late_tolerance_minutes),
        work_end_time: settings.work_end_time,
      });
    }
  }, [settings]);

  const loadRequests = useCallback(async () => {
    setLoadingReq(true);
    try {
      const params = new URLSearchParams({
        scope: "all",
        type: typeFilter,
        status: statusFilter,
      });
      const res = await fetch(`/api/requests?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setRequests(data.requests || []);
      }
    } finally {
      setLoadingReq(false);
    }
  }, [typeFilter, statusFilter]);

  const loadAttendance = useCallback(async (selectedMonth: string) => {
    setLoadingAtt(true);
    try {
      const res = await fetch(
        `/api/attendance?scope=all&month=${encodeURIComponent(selectedMonth)}`
      );
      if (res.ok) {
        const data = await res.json();
        setAttendanceList(data.records || []);
      }
    } finally {
      setLoadingAtt(false);
    }
  }, []);

  const loadEmployees = useCallback(async () => {
    setLoadingEmp(true);
    try {
      const res = await fetch("/api/employees");
      if (res.ok) {
        const data = await res.json();
        setEmployees(data.employees || []);
      }
    } finally {
      setLoadingEmp(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "approvals") loadRequests();
    if (activeTab === "attendance") loadAttendance(month);
    if (activeTab === "employees") loadEmployees();
  }, [activeTab, month, loadRequests, loadAttendance, loadEmployees]);

  async function handleReview(action: "approve" | "reject") {
    if (!reviewTarget) return;
    setProcessingId(reviewTarget.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/requests/${reviewTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, review_note: reviewNote }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Gagal memproses pengajuan.",
        });
        return;
      }
      setFeedback({ type: "success", text: data.message });
      setReviewTarget(null);
      setReviewNote("");
      await loadRequests();
      onUpdated();
    } finally {
      setProcessingId(null);
    }
  }

  async function handleCreateEmployee(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/employees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(empForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: data.error || "Gagal menambah karyawan.",
      });
      return;
    }
    setFeedback({ type: "success", text: data.message });
    setShowAddEmp(false);
    setEmpForm({
      employee_code: "",
      name: "",
      email: "",
      password: "",
      role: "employee",
      department: "",
      position: "",
      annual_leave_quota: 12,
    });
    await loadEmployees();
    onUpdated();
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_name: settingsForm.company_name,
        office_name: settingsForm.office_name,
        office_lat: Number(settingsForm.office_lat),
        office_lng: Number(settingsForm.office_lng),
        office_radius_m: Number(settingsForm.office_radius_m),
        work_start_time: settingsForm.work_start_time,
        late_tolerance_minutes: Number(settingsForm.late_tolerance_minutes),
        work_end_time: settingsForm.work_end_time,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: data.error || "Gagal menyimpan pengaturan.",
      });
      return;
    }
    setFeedback({ type: "success", text: data.message });
    onUpdated();
  }

  function useCurrentGpsForOffice() {
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setSettingsForm((prev) => ({
        ...prev,
        office_lat: pos.coords.latitude.toFixed(6),
        office_lng: pos.coords.longitude.toFixed(6),
      }));
    });
  }

  function exportAttendanceCsv() {
    const header = [
      "Tanggal",
      "NIP",
      "Nama",
      "Departemen",
      "Mode",
      "Jam Masuk",
      "Status Masuk",
      "Jarak Masuk (m)",
      "Jam Pulang",
      "Status Pulang",
    ];
    const rows = attendanceList.map((r) => [
      r.work_date,
      r.employee_code || "",
      `"${(r.employee_name || "").replaceAll('"', '""')}"`,
      `"${(r.department || "").replaceAll('"', '""')}"`,
      r.work_mode,
      formatTimeWIB(r.clock_in_at),
      r.clock_in_status || "-",
      r.clock_in_distance_m ?? "-",
      formatTimeWIB(r.clock_out_at),
      r.clock_out_status || "-",
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rekap-absensi-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Sub-Navigation Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setActiveTab("approvals");
            setFeedback(null);
          }}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer ${
            activeTab === "approvals"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          Persetujuan Pengajuan
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab("attendance");
            setFeedback(null);
          }}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer ${
            activeTab === "attendance"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <MapPin className="w-4 h-4" />
          Rekap Absensi Karyawan
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab("employees");
            setFeedback(null);
          }}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer ${
            activeTab === "employees"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Users className="w-4 h-4" />
          Karyawan &amp; Pengaturan Kantor
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-sm flex items-start gap-2.5 border ${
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

      {/* TAB 1: APPROVALS */}
      {activeTab === "approvals" && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Daftar Pengajuan Cuti, Sakit &amp; Izin Karyawan
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tinjau alasan, lampiran surat dokter, lalu setujui atau tolak.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 bg-white"
              >
                <option value="all">Semua Jenis</option>
                <option value="cuti">Cuti</option>
                <option value="sakit">Sakit</option>
                <option value="izin_pulang_cepat">Izin Pulang Cepat</option>
                <option value="izin_datang_terlambat">
                  Izin Datang Terlambat
                </option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 bg-white"
              >
                <option value="all">Semua Status</option>
                <option value="pending">Menunggu</option>
                <option value="approved">Disetujui</option>
                <option value="rejected">Ditolak</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                  <th className="py-3 px-5">Karyawan</th>
                  <th className="py-3 px-4">Pengajuan</th>
                  <th className="py-3 px-4">Tanggal / Jam</th>
                  <th className="py-3 px-4">Alasan</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loadingReq ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-slate-400"
                    >
                      Memuat daftar pengajuan...
                    </td>
                  </tr>
                ) : requests.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-slate-400"
                    >
                      Tidak ada pengajuan sesuai filter.
                    </td>
                  </tr>
                ) : (
                  requests.map((req) => (
                    <tr
                      key={req.id}
                      className="hover:bg-slate-50/70 transition"
                    >
                      <td className="py-3.5 px-5">
                        <p className="font-bold text-slate-900 text-sm">
                          {req.employee_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {req.employee_code} • {req.department}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <RequestTypeBadge type={req.request_type} />
                        {req.sub_category && (
                          <p className="text-xs text-slate-600 mt-1">
                            {req.sub_category}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs">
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
                        {req.attachment_name && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 mt-1">
                            <FileText className="w-3 h-3" />
                            Ada lampiran
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <RequestStatusBadge status={req.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setReviewTarget(req);
                            setReviewNote(req.review_note || "");
                          }}
                          className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer ${
                            req.status === "pending"
                              ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                              : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {req.status === "pending" ? "Tinjau" : "Detail"}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: ATTENDANCE RECAP */}
      {activeTab === "attendance" && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Rekap Absensi Seluruh Karyawan
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pantau jam kehadiran, jarak lokasi GPS, serta bukti foto selfie.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              />
              <button
                type="button"
                onClick={exportAttendanceCsv}
                disabled={attendanceList.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Ekspor CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                  <th className="py-3 px-5">Tanggal</th>
                  <th className="py-3 px-4">Karyawan</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4">Masuk</th>
                  <th className="py-3 px-4">Jarak GPS</th>
                  <th className="py-3 px-4">Pulang</th>
                  <th className="py-3 px-4 text-right">Foto &amp; Lokasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loadingAtt ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-10 text-center text-slate-400"
                    >
                      Memuat rekap absensi...
                    </td>
                  </tr>
                ) : attendanceList.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-10 text-center text-slate-400"
                    >
                      Belum ada data absensi di bulan ini.
                    </td>
                  </tr>
                ) : (
                  attendanceList.map((rec) => (
                    <tr
                      key={rec.id}
                      className="hover:bg-slate-50/70 transition"
                    >
                      <td className="py-3.5 px-5 font-semibold text-slate-900 whitespace-nowrap text-xs">
                        {formatDateID(rec.work_date)}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900 text-xs">
                          {rec.employee_name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {rec.employee_code} • {rec.department}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-700">
                          {rec.work_mode}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-mono text-xs font-semibold text-slate-800">
                          {formatTimeWIB(rec.clock_in_at)}
                        </p>
                        <div className="mt-1">
                          <AttendanceStatusBadge
                            status={rec.clock_in_status}
                            type="in"
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-600">
                        {rec.clock_in_distance_m !== null
                          ? `${rec.clock_in_distance_m.toLocaleString("id-ID")} m`
                          : "-"}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-mono text-xs font-semibold text-slate-800">
                          {formatTimeWIB(rec.clock_out_at)}
                        </p>
                        <div className="mt-1">
                          <AttendanceStatusBadge
                            status={rec.clock_out_status}
                            type="out"
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setPreviewAtt(rec)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 bg-indigo-50 px-2.5 py-1.5 rounded-lg cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Bukti
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: EMPLOYEES & COMPANY SETTINGS */}
      {activeTab === "employees" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Employee Directory */}
          <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Daftar Karyawan &amp; Kuota Cuti
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kelola akun karyawan yang dapat login ke portal HRD.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddEmp((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tambah Karyawan
              </button>
            </div>

            {showAddEmp && (
              <form
                onSubmit={handleCreateEmployee}
                className="p-5 bg-indigo-50/50 border-b border-indigo-100 space-y-3"
              >
                <p className="text-xs font-bold text-indigo-900">
                  Form Tambah Akun Karyawan Baru
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    placeholder="NIP (cth: EMP-004)"
                    value={empForm.employee_code}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, employee_code: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <input
                    required
                    placeholder="Nama Lengkap"
                    value={empForm.name}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, name: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <input
                    required
                    type="email"
                    placeholder="Email Perusahaan"
                    value={empForm.email}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, email: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <input
                    required
                    type="password"
                    minLength={6}
                    placeholder="Password (min. 6 karakter)"
                    value={empForm.password}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, password: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <input
                    required
                    placeholder="Departemen (cth: Marketing)"
                    value={empForm.department}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, department: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <input
                    required
                    placeholder="Jabatan (cth: Digital Marketer)"
                    value={empForm.position}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, position: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <select
                    value={empForm.role}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, role: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  >
                    <option value="employee">Role: Karyawan</option>
                    <option value="hrd">Role: Admin HRD</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    placeholder="Kuota Cuti Tahunan"
                    value={empForm.annual_leave_quota}
                    onChange={(e) =>
                      setEmpForm({
                        ...empForm,
                        annual_leave_quota: Number(e.target.value),
                      })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddEmp(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
                  >
                    Simpan Karyawan
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                    <th className="py-3 px-5">Karyawan</th>
                    <th className="py-3 px-4">Jabatan</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4 text-right">Sisa Cuti</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {loadingEmp ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-8 text-center text-slate-400"
                      >
                        Memuat data karyawan...
                      </td>
                    </tr>
                  ) : (
                    employees.map((emp) => (
                      <tr key={emp.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5">
                          <p className="font-bold text-slate-900 text-xs">
                            {emp.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {emp.employee_code} • {emp.email}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          <p className="font-semibold">{emp.position}</p>
                          <p className="text-[11px] text-slate-500">
                            {emp.department}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              emp.role === "hrd"
                                ? "bg-indigo-50 text-indigo-700"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {emp.role === "hrd" ? "Admin HRD" : "Karyawan"}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right text-xs font-bold text-slate-800 whitespace-nowrap">
                          {Math.max(
                            0,
                            emp.annual_leave_quota - emp.annual_leave_used
                          )}{" "}
                          / {emp.annual_leave_quota} hari
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Company & Office GPS Settings */}
          <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
            <div className="flex items-center gap-2.5 mb-5">
              <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                <Settings className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Pengaturan Kantor &amp; GPS
                </h3>
                <p className="text-xs text-slate-500">
                  Titik lokasi kantor dan jam kerja standar
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Perusahaan
                </label>
                <input
                  value={settingsForm.company_name}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      company_name: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Lokasi Kantor
                </label>
                <input
                  value={settingsForm.office_name}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      office_name: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Latitude Kantor
                  </label>
                  <input
                    value={settingsForm.office_lat}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        office_lat: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Longitude Kantor
                  </label>
                  <input
                    value={settingsForm.office_lng}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        office_lng: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={useCurrentGpsForOffice}
                className="w-full py-2 px-3 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                Gunakan Koordinat GPS Saya Saat Ini
              </button>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Radius (m)
                  </label>
                  <input
                    type="number"
                    value={settingsForm.office_radius_m}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        office_radius_m: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jam Masuk
                  </label>
                  <input
                    type="time"
                    value={settingsForm.work_start_time}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        work_start_time: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jam Pulang
                  </label>
                  <input
                    type="time"
                    value={settingsForm.work_end_time}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        work_end_time: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Toleransi Keterlambatan (Menit)
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={settingsForm.late_tolerance_minutes}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      late_tolerance_minutes: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold cursor-pointer"
              >
                Simpan Pengaturan Kantor
              </button>
            </form>
          </div>
        </div>
      )}

      {/* REVIEW MODAL */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-slate-900">
                  Tinjauan Pengajuan Karyawan
                </h4>
                <p className="text-xs text-slate-500">
                  {reviewTarget.employee_name} ({reviewTarget.employee_code})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <RequestTypeBadge type={reviewTarget.request_type} />
                <RequestStatusBadge status={reviewTarget.status} />
                {reviewTarget.sub_category && (
                  <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full">
                    {reviewTarget.sub_category}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200/70 text-xs">
                <div>
                  <p className="text-slate-500">Tanggal</p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {formatDateID(reviewTarget.start_date)}
                    {reviewTarget.end_date !== reviewTarget.start_date
                      ? ` – ${formatDateID(reviewTarget.end_date)}`
                      : ""}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">
                    {reviewTarget.requested_time ? "Jam Izin" : "Durasi"}
                  </p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {reviewTarget.requested_time
                      ? `${reviewTarget.requested_time} WIB`
                      : `${reviewTarget.total_days} Hari`}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-bold text-slate-500 uppercase mb-1">
                  Alasan Pemohon
                </p>
                <p className="text-sm text-slate-800 bg-slate-50 p-3.5 rounded-xl border border-slate-200/70 whitespace-pre-wrap">
                  {reviewTarget.reason}
                </p>
              </div>

              {reviewTarget.attachment_data && (
                <div>
                  <p className="text-xs font-bold text-slate-500 uppercase mb-1.5">
                    Lampiran ({reviewTarget.attachment_name})
                  </p>
                  {reviewTarget.attachment_data.startsWith("data:image/") ? (
                    <img
                      src={reviewTarget.attachment_data}
                      alt={reviewTarget.attachment_name || "Lampiran"}
                      className="w-full max-h-64 object-contain rounded-xl border border-slate-200 bg-slate-50"
                    />
                  ) : (
                    <a
                      href={reviewTarget.attachment_data}
                      download={reviewTarget.attachment_name || "lampiran"}
                      className="inline-flex items-center gap-2 text-xs font-bold text-indigo-600 bg-indigo-50 px-3.5 py-2 rounded-xl hover:bg-indigo-100"
                    >
                      <Download className="w-4 h-4" />
                      Unduh {reviewTarget.attachment_name}
                    </a>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Catatan HRD (Opsional)
                </label>
                <textarea
                  rows={2}
                  disabled={reviewTarget.status !== "pending"}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Tulis catatan persetujuan atau alasan penolakan..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm disabled:bg-slate-50"
                />
              </div>

              {reviewTarget.status === "pending" && (
                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={processingId === reviewTarget.id}
                    onClick={() => handleReview("reject")}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-sm border border-rose-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    Tolak
                  </button>
                  <button
                    type="button"
                    disabled={processingId === reviewTarget.id}
                    onClick={() => handleReview("approve")}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    Setujui Pengajuan
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ATTENDANCE PHOTO/LOCATION MODAL */}
      {previewAtt && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-slate-900">
                  {previewAtt.employee_name} — {formatDateID(previewAtt.work_date)}
                </h4>
                <p className="text-xs text-slate-500">
                  {previewAtt.employee_code} • {previewAtt.department} • Mode{" "}
                  {previewAtt.work_mode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewAtt(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase text-slate-500">
                  Absen Masuk ({formatTimeWIB(previewAtt.clock_in_at)})
                </p>
                {previewAtt.clock_in_photo ? (
                  <img
                    src={previewAtt.clock_in_photo}
                    alt="Foto Masuk"
                    className="w-full aspect-[4/3] object-cover rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="w-full aspect-[4/3] rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                    Tidak ada foto
                  </div>
                )}
                <p className="text-xs text-slate-600">
                  {previewAtt.clock_in_address || "-"}
                </p>
                {previewAtt.clock_in_lat !== null &&
                  previewAtt.clock_in_lng !== null && (
                    <a
                      href={`https://www.google.com/maps?q=${previewAtt.clock_in_lat},${previewAtt.clock_in_lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Lihat di Google Maps
                    </a>
                  )}
              </div>
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase text-slate-500">
                  Absen Pulang ({formatTimeWIB(previewAtt.clock_out_at)})
                </p>
                {previewAtt.clock_out_photo ? (
                  <img
                    src={previewAtt.clock_out_photo}
                    alt="Foto Pulang"
                    className="w-full aspect-[4/3] object-cover rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="w-full aspect-[4/3] rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                    Belum absen pulang
                  </div>
                )}
                <p className="text-xs text-slate-600">
                  {previewAtt.clock_out_address || "-"}
                </p>
                {previewAtt.clock_out_lat !== null &&
                  previewAtt.clock_out_lng !== null && (
                    <a
                      href={`https://www.google.com/maps?q=${previewAtt.clock_out_lat},${previewAtt.clock_out_lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Lihat di Google Maps
                    </a>
                  )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
