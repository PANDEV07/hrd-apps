"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  LocateFixed,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  Upload,
  X,
  AlertCircle,
} from "lucide-react";
import type { AttendanceRecord, CompanySettings, WorkMode } from "@/lib/types";
import {
  calculateDistanceMeters,
  formatDateID,
  formatFullDateID,
  formatTimeWIB,
  getJakartaDateString,
} from "@/lib/time";
import { AttendanceStatusBadge } from "./StatusBadge";

interface AttendanceSectionProps {
  todayAttendance: AttendanceRecord | null;
  settings: CompanySettings | null;
  onUpdated: () => void;
}

export function AttendanceSection({
  todayAttendance,
  settings,
  onUpdated,
}: AttendanceSectionProps) {
  const [clockText, setClockText] = useState("");
  const [workMode, setWorkMode] = useState<WorkMode>("WFO");
  const [note, setNote] = useState("");

  // GPS State
  const [gpsStatus, setGpsStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [coords, setCoords] = useState<{
    lat: number;
    lng: number;
    accuracy?: number;
  } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Camera State
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);

  // Submission & History
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [month, setMonth] = useState(() => getJakartaDateString().slice(0, 7));
  const [history, setHistory] = useState<AttendanceRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [previewRecord, setPreviewRecord] = useState<AttendanceRecord | null>(
    null
  );

  // Live WIB Clock
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const formatted = new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).format(now);
      setClockText(formatted.replaceAll(".", ":"));
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  // Cleanup camera stream on unmount
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  // Fetch GPS Location
  const detectLocation = useCallback(() => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      setGpsStatus("error");
      setGpsError("Browser Anda tidak mendukung deteksi lokasi GPS.");
      return;
    }
    setGpsStatus("loading");
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
        setGpsStatus("ready");
      },
      (err) => {
        setGpsStatus("error");
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            "Izin lokasi ditolak. Aktifkan izin lokasi di browser agar koordinat GPS tercatat."
          );
        } else {
          setGpsError(
            "Gagal mendeteksi GPS. Pastikan GPS/Location perangkat aktif lalu klik Coba Lagi."
          );
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 }
    );
  }, []);

  useEffect(() => {
    detectLocation();
  }, [detectLocation]);

  // Fetch Attendance History
  const loadHistory = useCallback(async (selectedMonth: string) => {
    setLoadingHistory(true);
    try {
      const res = await fetch(
        `/api/attendance?scope=mine&month=${encodeURIComponent(selectedMonth)}`
      );
      if (res.ok) {
        const data = await res.json();
        setHistory(data.records || []);
      }
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    loadHistory(month);
  }, [month, loadHistory]);

  // Camera controls
  async function startCamera() {
    setCameraError(null);
    setCapturedPhoto(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError(
        "Kamera tidak dapat diakses. Izinkan akses kamera di browser atau gunakan opsi unggah foto selfie."
      );
    }
  }

  function captureSelfie() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const targetWidth = 480;
    const ratio =
      video.videoHeight > 0 ? video.videoHeight / video.videoWidth : 0.75;
    const targetHeight = Math.round(targetWidth * ratio);
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Draw mirrored selfie
    ctx.save();
    ctx.scale(-1, 1);
    ctx.drawImage(video, -targetWidth, 0, targetWidth, targetHeight);
    ctx.restore();

    // Subtle timestamp watermark
    ctx.fillStyle = "rgba(15, 23, 42, 0.65)";
    ctx.fillRect(0, targetHeight - 28, targetWidth, 28);
    ctx.fillStyle = "#ffffff";
    ctx.font = "600 12px sans-serif";
    const stamp = `${getJakartaDateString()} ${clockText} WIB${
      coords ? ` • ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}` : ""
    }`;
    ctx.fillText(stamp, 10, targetHeight - 10);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
    setCapturedPhoto(dataUrl);
    stopCamera();
  }

  // Fallback upload selfie image if device has no webcam
  function handleFallbackPhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setCameraError("File harus berupa gambar (JPG/PNG).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const maxW = 480;
        const scale = Math.min(1, maxW / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setCapturedPhoto(canvas.toDataURL("image/jpeg", 0.75));
        setCameraError(null);
        stopCamera();
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  const distanceToOffice =
    coords && settings
      ? calculateDistanceMeters(
          coords.lat,
          coords.lng,
          Number(settings.office_lat),
          Number(settings.office_lng)
        )
      : null;

  const isWithinOfficeRadius =
    distanceToOffice !== null && settings
      ? distanceToOffice <= Number(settings.office_radius_m)
      : false;

  const hasClockedIn = Boolean(todayAttendance?.clock_in_at);
  const hasClockedOut = Boolean(todayAttendance?.clock_out_at);
  const nextAction: "clock_in" | "clock_out" | null = !hasClockedIn
    ? "clock_in"
    : !hasClockedOut
      ? "clock_out"
      : null;

  async function handleSubmitAttendance() {
    if (!nextAction) return;
    if (!capturedPhoto) {
      setFeedback({
        type: "error",
        text: "Silakan ambil foto selfie kamera terlebih dahulu sebelum menekan tombol absen.",
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const addressLabel = coords
        ? `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}${
            distanceToOffice !== null
              ? ` (${distanceToOffice}m dari ${settings?.office_name || "kantor"})`
              : ""
          }`
        : "GPS tidak tersedia";

      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: nextAction,
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
          address: addressLabel,
          photo: capturedPhoto,
          work_mode: workMode,
          note,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Gagal menyimpan data absensi.",
        });
        return;
      }

      setFeedback({
        type: "success",
        text: data.message || "Absensi berhasil tercatat!",
      });
      setCapturedPhoto(null);
      setNote("");
      await loadHistory(month);
      onUpdated();
    } catch {
      setFeedback({
        type: "error",
        text: "Terjadi kesalahan jaringan saat mengirim absensi.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Clock & Action Card */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Camera + GPS Capture Panel */}
        <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Absensi Online (GPS &amp; Kamera)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {formatFullDateID()} • Jam Kerja{" "}
                {settings?.work_start_time || "08:00"} –{" "}
                {settings?.work_end_time || "17:00"} WIB
              </p>
            </div>
            <div className="bg-slate-900 text-white px-4 py-2 rounded-xl font-mono text-lg font-bold tracking-wider flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-400" />
              <span>{clockText || "--:--:--"}</span>
              <span className="text-xs font-sans font-medium text-slate-400">
                WIB
              </span>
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

          {/* GPS Status Banner */}
          <div className="mb-5 rounded-xl bg-slate-50 border border-slate-200 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    gpsStatus === "ready"
                      ? isWithinOfficeRadius
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-amber-100 text-amber-700"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-slate-900">
                      Lokasi GPS Anda
                    </p>
                    {gpsStatus === "ready" && distanceToOffice !== null && (
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          isWithinOfficeRadius
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {isWithinOfficeRadius
                          ? `Dalam Radius Kantor (${distanceToOffice} m)`
                          : `Di Luar Radius (${distanceToOffice.toLocaleString("id-ID")} m dari kantor)`}
                      </span>
                    )}
                  </div>
                  {gpsStatus === "loading" && (
                    <p className="text-xs text-slate-500 mt-1">
                      Mendeteksi titik koordinat GPS perangkat...
                    </p>
                  )}
                  {gpsStatus === "ready" && coords && (
                    <p className="text-xs text-slate-600 font-mono mt-1">
                      Lat: {coords.lat.toFixed(6)}, Lng: {coords.lng.toFixed(6)}
                      {coords.accuracy ? ` (±${coords.accuracy}m)` : ""}
                    </p>
                  )}
                  {gpsStatus === "error" && (
                    <p className="text-xs text-rose-600 mt-1">{gpsError}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={detectLocation}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 bg-white border border-slate-200 px-3 py-1.5 rounded-lg shrink-0 cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                Perbarui
              </button>
            </div>
          </div>

          {nextAction ? (
            <div className="space-y-4">
              {/* Camera Viewport */}
              <div className="rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 relative aspect-[4/3] max-h-80 w-full flex items-center justify-center">
                {capturedPhoto ? (
                  <>
                    <img
                      src={capturedPhoto}
                      alt="Preview Foto Selfie Absensi"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setCapturedPhoto(null)}
                      className="absolute top-3 right-3 bg-slate-900/75 hover:bg-slate-900 text-white text-xs font-semibold px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Ulangi Foto
                    </button>
                  </>
                ) : cameraActive ? (
                  <>
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full h-full object-cover -scale-x-100"
                    />
                    <div className="absolute bottom-4 inset-x-0 flex justify-center gap-3">
                      <button
                        type="button"
                        onClick={captureSelfie}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm px-5 py-2.5 rounded-full shadow-lg inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                        Ambil Foto Selfie
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="bg-slate-800/80 hover:bg-slate-800 text-white text-sm px-4 py-2.5 rounded-full cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="text-center p-6 text-slate-300">
                    <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center mx-auto mb-3">
                      <Camera className="w-7 h-7 text-sky-300" />
                    </div>
                    <p className="text-sm font-semibold text-white">
                      Verifikasi Foto Kamera
                    </p>
                    <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
                      Ambil foto wajah secara langsung untuk membuktikan
                      kehadiran{" "}
                      {nextAction === "clock_in" ? "masuk" : "pulang"}.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={startCamera}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-4 py-2.5 rounded-xl inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                        Buka Kamera
                      </button>
                      <label className="bg-white/10 hover:bg-white/20 text-white text-xs font-semibold px-4 py-2.5 rounded-xl inline-flex items-center gap-2 cursor-pointer">
                        <Upload className="w-4 h-4" />
                        Unggah Foto
                        <input
                          type="file"
                          accept="image/*"
                          capture="user"
                          onChange={handleFallbackPhotoUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                )}
                <canvas ref={canvasRef} className="hidden" />
              </div>

              {cameraError && (
                <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {cameraError}
                </p>
              )}

              {/* Work Mode & Note */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {nextAction === "clock_in" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Mode Kerja Hari Ini
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(["WFO", "WFH", "Dinas"] as WorkMode[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setWorkMode(mode)}
                          className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            workMode === mode
                              ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                              : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300"
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className={nextAction === "clock_out" ? "sm:col-span-2" : ""}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Catatan Kehadiran (Opsional)
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={
                      nextAction === "clock_in"
                        ? "Contoh: Meeting klien pagi / WFH sesuai jadwal"
                        : "Contoh: Laporan harian selesai"
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={submitting || !capturedPhoto}
                onClick={handleSubmitAttendance}
                className={`w-full py-3 px-4 rounded-xl font-bold text-sm text-white shadow-sm inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  nextAction === "clock_in"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-indigo-600 hover:bg-indigo-700"
                }`}
              >
                {nextAction === "clock_in" ? (
                  <>
                    <LogIn className="w-4 h-4" />
                    {submitting
                      ? "Menyimpan Absen Masuk..."
                      : "Konfirmasi Absen Masuk Sekarang"}
                  </>
                ) : (
                  <>
                    <LogOut className="w-4 h-4" />
                    {submitting
                      ? "Menyimpan Absen Pulang..."
                      : "Konfirmasi Absen Pulang Sekarang"}
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 text-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-2" />
              <h3 className="text-base font-bold text-emerald-900">
                Absensi Hari Ini Sudah Lengkap
              </h3>
              <p className="text-xs text-emerald-700 mt-1">
                Masuk: {formatTimeWIB(todayAttendance?.clock_in_at)} • Pulang:{" "}
                {formatTimeWIB(todayAttendance?.clock_out_at)}
              </p>
            </div>
          )}
        </div>

        {/* Right Today's Summary Panel */}
        <div className="xl:col-span-5 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
            <h3 className="text-base font-bold text-slate-900 mb-4">
              Status Kehadiran Hari Ini
            </h3>
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-slate-500">
                    Absen Masuk
                  </span>
                  <AttendanceStatusBadge
                    status={todayAttendance?.clock_in_status}
                    type="in"
                  />
                </div>
                <p className="text-xl font-extrabold text-slate-900">
                  {formatTimeWIB(todayAttendance?.clock_in_at)}
                </p>
                {todayAttendance?.clock_in_address && (
                  <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">
                      {todayAttendance.clock_in_address}
                    </span>
                  </p>
                )}
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-slate-500">
                    Absen Pulang
                  </span>
                  <AttendanceStatusBadge
                    status={todayAttendance?.clock_out_status}
                    type="out"
                  />
                </div>
                <p className="text-xl font-extrabold text-slate-900">
                  {formatTimeWIB(todayAttendance?.clock_out_at)}
                </p>
                {todayAttendance?.clock_out_address && (
                  <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">
                      {todayAttendance.clock_out_address}
                    </span>
                  </p>
                )}
              </div>

              <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-900 space-y-1">
                <p className="font-bold">Ketentuan Jam Kerja Kantor:</p>
                <p>
                  • Jam masuk:{" "}
                  <strong>{settings?.work_start_time || "08:00"} WIB</strong>{" "}
                  (toleransi {settings?.late_tolerance_minutes ?? 15} menit)
                </p>
                <p>
                  • Jam pulang:{" "}
                  <strong>{settings?.work_end_time || "17:00"} WIB</strong>
                </p>
                <p>
                  • Lokasi kantor:{" "}
                  <strong>{settings?.office_name || "Kantor Pusat"}</strong>{" "}
                  (radius {settings?.office_radius_m || 250} meter)
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Monthly Attendance History Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Riwayat Absensi Saya
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Klik ikon mata untuk melihat foto selfie &amp; koordinat GPS
            </p>
          </div>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                <th className="py-3 px-5">Tanggal</th>
                <th className="py-3 px-4">Mode</th>
                <th className="py-3 px-4">Jam Masuk</th>
                <th className="py-3 px-4">Status Masuk</th>
                <th className="py-3 px-4">Jam Pulang</th>
                <th className="py-3 px-4">Status Pulang</th>
                <th className="py-3 px-4 text-right">Bukti</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loadingHistory ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Memuat riwayat absensi...
                  </td>
                </tr>
              ) : history.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Belum ada catatan absensi pada bulan ini.
                  </td>
                </tr>
              ) : (
                history.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3.5 px-5 font-semibold text-slate-900 whitespace-nowrap">
                      {formatDateID(rec.work_date)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-700">
                        {rec.work_mode}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {formatTimeWIB(rec.clock_in_at)}
                    </td>
                    <td className="py-3.5 px-4">
                      <AttendanceStatusBadge
                        status={rec.clock_in_status}
                        type="in"
                      />
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {formatTimeWIB(rec.clock_out_at)}
                    </td>
                    <td className="py-3.5 px-4">
                      <AttendanceStatusBadge
                        status={rec.clock_out_status}
                        type="out"
                      />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setPreviewRecord(rec)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 bg-indigo-50 px-2.5 py-1 rounded-lg cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Detail
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail Modal */}
      {previewRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-slate-900">
                  Bukti Absensi — {formatDateID(previewRecord.work_date)}
                </h4>
                <p className="text-xs text-slate-500">
                  Mode Kerja: {previewRecord.work_mode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRecord(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Clock In */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-500">
                    Absen Masuk
                  </span>
                  <AttendanceStatusBadge
                    status={previewRecord.clock_in_status}
                    type="in"
                  />
                </div>
                {previewRecord.clock_in_photo ? (
                  <img
                    src={previewRecord.clock_in_photo}
                    alt="Foto Masuk"
                    className="w-full aspect-[4/3] object-cover rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="w-full aspect-[4/3] rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                    Tidak ada foto
                  </div>
                )}
                <p className="text-sm font-bold text-slate-900">
                  {formatTimeWIB(previewRecord.clock_in_at)}
                </p>
                <p className="text-xs text-slate-600">
                  {previewRecord.clock_in_address || "-"}
                </p>
                {previewRecord.clock_in_lat !== null &&
                  previewRecord.clock_in_lng !== null && (
                    <a
                      href={`https://www.google.com/maps?q=${previewRecord.clock_in_lat},${previewRecord.clock_in_lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Buka di Google Maps
                    </a>
                  )}
                {previewRecord.clock_in_note && (
                  <p className="text-xs text-slate-500 italic">
                    Catatan: {previewRecord.clock_in_note}
                  </p>
                )}
              </div>

              {/* Clock Out */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-500">
                    Absen Pulang
                  </span>
                  <AttendanceStatusBadge
                    status={previewRecord.clock_out_status}
                    type="out"
                  />
                </div>
                {previewRecord.clock_out_photo ? (
                  <img
                    src={previewRecord.clock_out_photo}
                    alt="Foto Pulang"
                    className="w-full aspect-[4/3] object-cover rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="w-full aspect-[4/3] rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                    Belum absen pulang
                  </div>
                )}
                <p className="text-sm font-bold text-slate-900">
                  {formatTimeWIB(previewRecord.clock_out_at)}
                </p>
                <p className="text-xs text-slate-600">
                  {previewRecord.clock_out_address || "-"}
                </p>
                {previewRecord.clock_out_lat !== null &&
                  previewRecord.clock_out_lng !== null && (
                    <a
                      href={`https://www.google.com/maps?q=${previewRecord.clock_out_lat},${previewRecord.clock_out_lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Buka di Google Maps
                    </a>
                  )}
                {previewRecord.clock_out_note && (
                  <p className="text-xs text-slate-500 italic">
                    Catatan: {previewRecord.clock_out_note}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
