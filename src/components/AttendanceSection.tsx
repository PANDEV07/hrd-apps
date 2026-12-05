"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  LocateFixed,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  SwitchCamera,
  Upload,
  X,
} from "lucide-react";
import type { AttendanceRecord, CompanySettings, WorkMode } from "@/lib/types";
import { WORK_MODE_LABELS } from "@/lib/types";
import {
  calculateDistanceMeters,
  formatDateID,
  formatFullDateID,
  formatTimeWIB,
  getJakartaDateString,
} from "@/lib/time";
import { fetchWithCache, getCached, invalidateCache } from "@/lib/clientCache";
import {
  ApprovalStepper,
  AttendanceApprovalBadge,
  AttendanceStatusBadge,
} from "./StatusBadge";
import { getCurrentWibTimeString, WibClock } from "./WibClock";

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
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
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
  const initialHistoryUrl = `/api/attendance?scope=mine&month=${encodeURIComponent(month)}`;
  const initialHistoryCached = getCached<{ records?: AttendanceRecord[] }>(
    initialHistoryUrl
  );
  const [history, setHistory] = useState<AttendanceRecord[]>(
    () => initialHistoryCached?.records || []
  );
  const [loadingHistory, setLoadingHistory] = useState(
    () => !initialHistoryCached
  );
  const [previewRecord, setPreviewRecord] = useState<AttendanceRecord | null>(
    null
  );
  const [loadingPhotos, setLoadingPhotos] = useState(false);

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

  const detectLocation = useCallback(() => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      setGpsStatus("error");
      setGpsError("Your browser does not support GPS geolocation.");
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
            "Location permission denied. Enable location access in your browser settings to record GPS coordinates."
          );
        } else {
          setGpsError(
            "Unable to detect GPS. Make sure device Location/GPS is enabled, then tap Refresh."
          );
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 }
    );
  }, []);

  useEffect(() => {
    detectLocation();
  }, [detectLocation]);

  const loadHistory = useCallback(
    async (selectedMonth: string, force = false) => {
      const url = `/api/attendance?scope=mine&month=${encodeURIComponent(selectedMonth)}`;
      const cached = !force
        ? getCached<{ records?: AttendanceRecord[] }>(url)
        : null;
      if (cached?.records) {
        setHistory(cached.records);
        setLoadingHistory(false);
      } else if (!force) {
        setLoadingHistory(true);
      }
      try {
        const data = await fetchWithCache<{ records?: AttendanceRecord[] }>(
          url,
          { force }
        );
        if (data?.records) {
          setHistory(data.records);
        }
      } finally {
        setLoadingHistory(false);
      }
    },
    []
  );

  async function openPreviewRecord(rec: AttendanceRecord) {
    setPreviewRecord(rec);
    const needsPhotos =
      (rec.has_clock_in_photo && !rec.clock_in_photo) ||
      (rec.has_clock_out_photo && !rec.clock_out_photo);
    if (!needsPhotos) return;
    setLoadingPhotos(true);
    try {
      const res = await fetch(`/api/attendance/${rec.id}`);
      if (res.ok) {
        const data = await res.json();
        setPreviewRecord((prev) =>
          prev && prev.id === rec.id
            ? {
                ...prev,
                clock_in_photo: data.clock_in_photo ?? prev.clock_in_photo,
                clock_out_photo: data.clock_out_photo ?? prev.clock_out_photo,
              }
            : prev
        );
      }
    } finally {
      setLoadingPhotos(false);
    }
  }

  useEffect(() => {
    loadHistory(month);
  }, [month, loadHistory]);

  async function startCamera(targetFacing: "user" | "environment" = facingMode) {
    stopCamera();
    setCameraError(null);
    setCapturedPhoto(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: targetFacing },
          width: { ideal: 720 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setFacingMode(targetFacing);
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError(
        "Unable to access camera. Allow camera permission in your browser or tap Phone Camera / Gallery."
      );
    }
  }

  function handleSwitchCamera() {
    const nextFacing = facingMode === "user" ? "environment" : "user";
    startCamera(nextFacing);
  }

  function captureSelfie() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const targetWidth = 480;
    const ratio =
      video.videoHeight > 0 ? video.videoHeight / video.videoWidth : 1.25;
    const targetHeight = Math.round(targetWidth * ratio);
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (facingMode === "user") {
      ctx.save();
      ctx.scale(-1, 1);
      ctx.drawImage(video, -targetWidth, 0, targetWidth, targetHeight);
      ctx.restore();
    } else {
      ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
    }

    ctx.fillStyle = "rgba(15, 23, 42, 0.7)";
    ctx.fillRect(0, targetHeight - 30, targetWidth, 30);
    ctx.fillStyle = "#ffffff";
    ctx.font = "600 12px sans-serif";
    const stamp = `${getJakartaDateString()} ${getCurrentWibTimeString()} WITA${
      coords ? ` • ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}` : ""
    }`;
    ctx.fillText(stamp, 10, targetHeight - 10);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
    setCapturedPhoto(dataUrl);
    stopCamera();
  }

  function handleFallbackPhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setCameraError("File must be an image (JPG/PNG).");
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
        text: "Please take a selfie photo first before confirming attendance.",
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const addressLabel = coords
        ? `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}${
            distanceToOffice !== null
              ? ` (${distanceToOffice}m from ${settings?.office_name || "office"})`
              : ""
          }`
        : "GPS unavailable";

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
          text: data.error || "Failed to record attendance.",
        });
        return;
      }

      setFeedback({
        type: "success",
        text: data.message || "Attendance recorded successfully!",
      });
      setCapturedPhoto(null);
      setNote("");
      invalidateCache("/api/attendance");
      await loadHistory(month, true);
      onUpdated();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while submitting attendance.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Mobile Quick Status Bar */}
      <div className="xl:hidden rounded-xl bg-[#132622] border border-[#223d37] text-[#f4f1ea] p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <p className="text-[11px] text-[#a7bcb6] font-medium">
              {formatFullDateID()}
            </p>
            <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums">
              <WibClock />{" "}
              <span className="text-xs font-sans font-medium text-[#c7a76c]">
                WITA
              </span>
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-white/10 border border-white/10 font-mono text-[11px] font-medium tabular-nums">
            {settings?.work_start_time || "08:00"} –{" "}
            {settings?.work_end_time || "17:00"}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="bg-white/5 border border-white/10 rounded-lg px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-[#9cb4ad]">
              Clock In
            </p>
            <p className="font-mono text-sm font-semibold tabular-nums mt-0.5">
              {formatTimeWIB(todayAttendance?.clock_in_at)}
            </p>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-lg px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-[#9cb4ad]">
              Clock Out
            </p>
            <p className="font-mono text-sm font-semibold tabular-nums mt-0.5">
              {formatTimeWIB(todayAttendance?.clock_out_at)}
            </p>
          </div>
        </div>
      </div>

      {/* Main Capture Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6">
        {/* Camera + GPS Capture Panel */}
        <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 sm:p-6">
          <div className="hidden xl:flex items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Online Attendance (GPS &amp; Camera)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {formatFullDateID()} • Working Hours{" "}
                {settings?.work_start_time || "08:00"} –{" "}
                {settings?.work_end_time || "17:00"} WITA
              </p>
            </div>
            <div className="bg-slate-900 text-white px-4 py-2 rounded-xl font-mono text-lg font-bold tracking-wider flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-400" />
              <WibClock />
              <span className="text-xs font-sans font-medium text-slate-400">
                WITA
              </span>
            </div>
          </div>

          {feedback && (
            <div
              className={`mb-4 rounded-xl px-4 py-3 text-sm flex items-start gap-2.5 border ${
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
          <div className="mb-4 rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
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
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="text-xs sm:text-sm font-bold text-slate-900">
                      GPS Location
                    </p>
                    {gpsStatus === "ready" && distanceToOffice !== null && (
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          isWithinOfficeRadius
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {isWithinOfficeRadius
                          ? `Within Office Area (${distanceToOffice} m)`
                          : `${distanceToOffice.toLocaleString("en-US")} m from office`}
                      </span>
                    )}
                  </div>
                  {gpsStatus === "loading" && (
                    <p className="text-xs text-slate-500 mt-0.5">
                      Detecting device GPS coordinates...
                    </p>
                  )}
                  {gpsStatus === "ready" && coords && (
                    <p className="text-[11px] text-slate-600 font-mono mt-0.5 truncate">
                      {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                      {coords.accuracy ? ` (±${coords.accuracy}m)` : ""}
                    </p>
                  )}
                  {gpsStatus === "error" && (
                    <p className="text-xs text-rose-600 mt-0.5">{gpsError}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={detectLocation}
                className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-700 bg-white border border-slate-200 px-3 py-2 rounded-xl shrink-0 cursor-pointer active:scale-95 transition"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          </div>

          {nextAction ? (
            <div className="space-y-4">
              {/* Mobile-Friendly Camera Viewport */}
              <div className="rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 relative aspect-[3/4] sm:aspect-[4/3] max-h-[420px] sm:max-h-80 w-full flex items-center justify-center">
                {capturedPhoto ? (
                  <>
                    <img
                      src={capturedPhoto}
                      alt="Attendance Selfie Preview"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setCapturedPhoto(null)}
                      className="absolute top-3 right-3 bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-bold px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Retake Photo
                    </button>
                  </>
                ) : cameraActive ? (
                  <>
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className={`w-full h-full object-cover ${
                        facingMode === "user" ? "-scale-x-100" : ""
                      }`}
                    />
                    <button
                      type="button"
                      onClick={handleSwitchCamera}
                      title="Switch Front/Rear Camera"
                      className="absolute top-3 right-3 bg-slate-900/75 text-white p-2.5 rounded-full shadow-md active:scale-95 transition cursor-pointer"
                    >
                      <SwitchCamera className="w-5 h-5" />
                    </button>
                    <div className="absolute bottom-4 inset-x-4 flex items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={captureSelfie}
                        className="flex-1 sm:flex-none min-h-[48px] bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white font-bold text-sm px-6 py-3 rounded-full shadow-xl inline-flex items-center justify-center gap-2 cursor-pointer transition"
                      >
                        <Camera className="w-5 h-5" />
                        Capture Photo
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="min-h-[48px] bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-bold px-4 py-3 rounded-full cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="text-center p-6 text-slate-300 w-full">
                    <div className="w-16 h-16 rounded-2xl bg-white/10 flex items-center justify-center mx-auto mb-3">
                      <Camera className="w-8 h-8 text-sky-300" />
                    </div>
                    <p className="text-base font-bold text-white">
                      {nextAction === "clock_in"
                        ? "Clock-In Selfie"
                        : "Clock-Out Selfie"}
                    </p>
                    <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
                      Take a live photo using your phone or laptop camera to
                      verify your attendance.
                    </p>
                    <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 max-w-xs mx-auto">
                      <button
                        type="button"
                        onClick={() => startCamera("user")}
                        className="min-h-[46px] bg-indigo-600 hover:bg-indigo-500 active:scale-98 text-white text-sm font-bold px-5 py-3 rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer transition"
                      >
                        <Camera className="w-4 h-4" />
                        Open Live Camera
                      </button>
                      <label className="min-h-[46px] bg-white/15 hover:bg-white/25 text-white text-xs font-bold px-4 py-3 rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer transition">
                        <Upload className="w-4 h-4" />
                        Phone Camera / Gallery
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
                <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                  {cameraError}
                </p>
              )}

              {/* Work Mode & Note */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {nextAction === "clock_in" && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Today&apos;s Work Mode
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(["WFO", "WFH", "Dinas"] as WorkMode[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setWorkMode(mode)}
                          className={`min-h-[44px] rounded-xl text-xs font-extrabold border transition cursor-pointer active:scale-95 ${
                            workMode === mode
                              ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                              : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300"
                          }`}
                        >
                          {WORK_MODE_LABELS[mode]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div
                  className={nextAction === "clock_out" ? "sm:col-span-2" : ""}
                >
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Attendance Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={
                      nextAction === "clock_in"
                        ? "e.g. Morning shift / client visit"
                        : "e.g. Daily report submitted"
                    }
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={submitting || !capturedPhoto}
                onClick={handleSubmitAttendance}
                className={`w-full min-h-[52px] py-3.5 px-4 rounded-2xl font-extrabold text-sm sm:text-base text-white shadow-md inline-flex items-center justify-center gap-2 transition cursor-pointer active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed ${
                  nextAction === "clock_in"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-indigo-600 hover:bg-indigo-700"
                }`}
              >
                {nextAction === "clock_in" ? (
                  <>
                    <LogIn className="w-5 h-5" />
                    {submitting ? "Saving Clock-In..." : "Confirm Clock In"}
                  </>
                ) : (
                  <>
                    <LogOut className="w-5 h-5" />
                    {submitting ? "Saving Clock-Out..." : "Confirm Clock Out"}
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 text-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-2" />
              <h3 className="text-base font-bold text-emerald-900">
                Today&apos;s Attendance Is Complete
              </h3>
              <p className="text-xs text-emerald-700 mt-1">
                Clock In: {formatTimeWIB(todayAttendance?.clock_in_at)} • Clock
                Out: {formatTimeWIB(todayAttendance?.clock_out_at)}
              </p>
            </div>
          )}
        </div>

        {/* Desktop Right Summary Panel */}
        <div className="xl:col-span-5 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 sm:p-6">
            <h3 className="text-base font-bold text-slate-900 mb-4">
              Attendance Summary &amp; Office Policy
            </h3>
            <div className="space-y-3.5">
              <div className="hidden xl:block p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-slate-500">
                    Clock In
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

              <div className="hidden xl:block p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-slate-500">
                    Clock Out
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

              <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-900 space-y-1.5">
                <p className="font-bold">Office Working Hours Policy:</p>
                <p>
                  • Start time:{" "}
                  <strong>{settings?.work_start_time || "08:00"} WITA</strong>{" "}
                  (grace period: {settings?.late_tolerance_minutes ?? 15} mins)
                </p>
                <p>
                  • End time:{" "}
                  <strong>{settings?.work_end_time || "17:00"} WITA</strong>
                </p>
                <p>
                  • Office location:{" "}
                  <strong>{settings?.office_name || "Head Office"}</strong>{" "}
                  (radius {settings?.office_radius_m || 250} meters)
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Monthly Attendance History: Mobile Cards + Desktop Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              My Attendance History
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tap details to inspect selfie photo &amp; GPS coordinates
            </p>
          </div>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {/* Mobile Card View (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {loadingHistory ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Loading attendance history...
            </div>
          ) : history.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No attendance records for this month.
            </div>
          ) : (
            history.map((rec) => (
              <div
                key={rec.id}
                onClick={() => openPreviewRecord(rec)}
                className="p-4 active:bg-slate-50 transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {formatDateID(rec.work_date)}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700">
                      {WORK_MODE_LABELS[rec.work_mode] || rec.work_mode}
                    </span>
                    <AttendanceApprovalBadge status={rec.approval_status} />
                  </div>
                  <span className="text-xs font-bold text-indigo-600 inline-flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5" />
                    Proof
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                    <p className="text-[10px] text-slate-400 font-semibold uppercase">
                      Clock In
                    </p>
                    <p className="font-mono font-bold text-slate-800 mt-0.5">
                      {formatTimeWIB(rec.clock_in_at)}
                    </p>
                    <div className="mt-1">
                      <AttendanceStatusBadge
                        status={rec.clock_in_status}
                        type="in"
                      />
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                    <p className="text-[10px] text-slate-400 font-semibold uppercase">
                      Clock Out
                    </p>
                    <p className="font-mono font-bold text-slate-800 mt-0.5">
                      {formatTimeWIB(rec.clock_out_at)}
                    </p>
                    <div className="mt-1">
                      <AttendanceStatusBadge
                        status={rec.clock_out_status}
                        type="out"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table View (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                <th className="py-3 px-5">Date</th>
                <th className="py-3 px-3">Mode</th>
                <th className="py-3 px-3">Clock In</th>
                <th className="py-3 px-3">Clock Out</th>
                <th className="py-3 px-3">Approval</th>
                <th className="py-3 px-4 text-right">Proof</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loadingHistory ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Loading attendance history...
                  </td>
                </tr>
              ) : history.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No attendance records for this month.
                  </td>
                </tr>
              ) : (
                history.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3.5 px-5 font-semibold text-slate-900 whitespace-nowrap text-xs">
                      {formatDateID(rec.work_date)}
                    </td>
                    <td className="py-3.5 px-3">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-700">
                        {WORK_MODE_LABELS[rec.work_mode] || rec.work_mode}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <p className="font-mono text-xs text-slate-800 font-semibold">
                        {formatTimeWIB(rec.clock_in_at)}
                      </p>
                      <div className="mt-1">
                        <AttendanceStatusBadge
                          status={rec.clock_in_status}
                          type="in"
                        />
                      </div>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <p className="font-mono text-xs text-slate-800 font-semibold">
                        {formatTimeWIB(rec.clock_out_at)}
                      </p>
                      <div className="mt-1">
                        <AttendanceStatusBadge
                          status={rec.clock_out_status}
                          type="out"
                        />
                      </div>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <AttendanceApprovalBadge status={rec.approval_status} />
                      {rec.manager_approver_name && (
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          1. Mgr: {rec.manager_approver_name}
                        </p>
                      )}
                      {rec.approver_name && (
                        <p className="text-[10px] text-slate-400">
                          2. HR: {rec.approver_name}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openPreviewRecord(rec)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 bg-indigo-50 px-2.5 py-1 rounded-lg cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Details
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
                  Attendance Proof — {formatDateID(previewRecord.work_date)}
                </h4>
                <p className="text-xs text-slate-500">
                  Work Mode:{" "}
                  {WORK_MODE_LABELS[previewRecord.work_mode] ||
                    previewRecord.work_mode}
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
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-500">
                    Clock In
                  </span>
                  <AttendanceStatusBadge
                    status={previewRecord.clock_in_status}
                    type="in"
                  />
                </div>
                {previewRecord.clock_in_photo ? (
                  <img
                    src={previewRecord.clock_in_photo}
                    alt="Clock-In Photo"
                    className="w-full aspect-[4/3] object-cover rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="w-full aspect-[4/3] rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                    {loadingPhotos && previewRecord.has_clock_in_photo
                      ? "Loading photo..."
                      : "No photo"}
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
                      Open in Google Maps
                    </a>
                  )}
                {previewRecord.clock_in_note && (
                  <p className="text-xs text-slate-500 italic">
                    Note: {previewRecord.clock_in_note}
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-500">
                    Clock Out
                  </span>
                  <AttendanceStatusBadge
                    status={previewRecord.clock_out_status}
                    type="out"
                  />
                </div>
                {previewRecord.clock_out_photo ? (
                  <img
                    src={previewRecord.clock_out_photo}
                    alt="Clock-Out Photo"
                    className="w-full aspect-[4/3] object-cover rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="w-full aspect-[4/3] rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                    {loadingPhotos && previewRecord.has_clock_out_photo
                      ? "Loading photo..."
                      : "Not clocked out yet"}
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
                      Open in Google Maps
                    </a>
                  )}
                {previewRecord.clock_out_note && (
                  <p className="text-xs text-slate-500 italic">
                    Note: {previewRecord.clock_out_note}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2 pt-3 border-t border-slate-100">
                <ApprovalStepper
                  status={previewRecord.approval_status}
                  managerStatus={previewRecord.manager_approval_status}
                  managerName={previewRecord.manager_name}
                  managerReviewerName={previewRecord.manager_approver_name}
                  managerNote={previewRecord.manager_approval_note}
                  hrReviewerName={previewRecord.approver_name}
                  hrNote={previewRecord.approval_note}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
