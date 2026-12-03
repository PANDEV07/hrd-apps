"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  X,
} from "lucide-react";
import type {
  AnnouncementRecord,
  AttendanceRecord,
  CompanySettings,
  RequestType,
  UserProfile,
} from "@/lib/types";
import { LoginView } from "./LoginView";
import { DashboardHome, type PortalTab } from "./DashboardHome";
import { AttendanceSection } from "./AttendanceSection";
import { RequestFormSection } from "./RequestFormSection";
import { HrdAdminSection } from "./HrdAdminSection";

interface SessionData {
  databaseConfigured: boolean;
  user: UserProfile | null;
  settings: CompanySettings | null;
  todayAttendance: AttendanceRecord | null;
  announcements?: AnnouncementRecord[];
  summary: {
    myPendingRequests: number;
    monthAttendance: {
      total_days: number;
      on_time_days: number;
      late_days: number;
    };
    hrd: {
      pendingRequests: number;
      presentToday: number;
      totalEmployees: number;
    } | null;
  };
}

export function PortalShell() {
  const [session, setSession] = useState<SessionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<PortalTab>("dashboard");
  const [selectedLeaveType, setSelectedLeaveType] =
    useState<RequestType>("cuti");
  const [mobileOpen, setMobileOpen] = useState(false);

  // Change password modal state
  const [showChangePw, setShowChangePw] = useState(false);
  const [pwForm, setPwForm] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [pwSubmitting, setPwSubmitting] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setSession(data);
      } else {
        setSession({
          databaseConfigured: true,
          user: null,
          settings: null,
          todayAttendance: null,
          announcements: [],
          summary: {
            myPendingRequests: 0,
            monthAttendance: { total_days: 0, on_time_days: 0, late_days: 0 },
            hrd: null,
          },
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  function handleNavigate(tab: PortalTab, leaveType?: RequestType) {
    if (leaveType) {
      setSelectedLeaveType(leaveType);
    }
    setActiveTab(tab);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setActiveTab("dashboard");
    await loadSession();
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwFeedback(null);
    if (pwForm.new_password !== pwForm.confirm_password) {
      setPwFeedback({
        type: "error",
        text: "Konfirmasi password baru tidak cocok.",
      });
      return;
    }
    setPwSubmitting(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          current_password: pwForm.current_password,
          new_password: pwForm.new_password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwFeedback({
          type: "error",
          text: data.error || "Gagal mengganti password.",
        });
        return;
      }
      setPwFeedback({
        type: "success",
        text: data.message || "Password berhasil diperbarui.",
      });
      setPwForm({
        current_password: "",
        new_password: "",
        confirm_password: "",
      });
    } finally {
      setPwSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-3">
        <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center animate-pulse">
          <Building2 className="w-5 h-5" />
        </div>
        <p className="text-sm font-semibold text-slate-600">
          Memuat Portal HRD...
        </p>
      </div>
    );
  }

  if (!session?.user) {
    return (
      <LoginView
        databaseConfigured={session?.databaseConfigured ?? true}
        onLoginSuccess={loadSession}
      />
    );
  }

  const user = session.user;

  const navItems: Array<{
    id: PortalTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    hrdOnly?: boolean;
  }> = [
    { id: "dashboard", label: "Beranda", icon: LayoutDashboard },
    { id: "attendance", label: "Absensi Online", icon: Camera },
    { id: "leave", label: "Leave, Lembur & Koreksi", icon: Calendar },
    {
      id: "hrd",
      label: "Panel Admin HRD",
      icon: ShieldCheck,
      badge: session.summary?.hrd?.pendingRequests || 0,
      hrdOnly: true,
    },
  ];

  const visibleNavItems = navItems.filter(
    (item) => !item.hrdOnly || user.role === "hrd"
  );

  const initials = user.name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-72 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200/80 z-30">
        <div className="p-6 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="font-extrabold text-slate-900 tracking-tight truncate">
                NusantaraHR
              </p>
              <p className="text-[11px] font-medium text-slate-500 truncate">
                {session.settings?.company_name || "Portal HRD Perusahaan"}
              </p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  active
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 ${
                      active ? "text-indigo-600" : "text-slate-400"
                    }`}
                  />
                  {item.label}
                </span>
                {item.badge && item.badge > 0 ? (
                  <span className="bg-amber-500 text-white text-[11px] font-bold px-2 py-0.5 rounded-full">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-2">
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200/70">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 truncate">
                {user.name}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                {user.role === "hrd" ? "Admin HRD" : user.position}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setShowChangePw(true);
                setPwFeedback(null);
              }}
              className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Password
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col shadow-2xl z-10">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </div>
                <span className="font-extrabold text-slate-900">
                  NusantaraHR
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      handleNavigate(item.id);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold ${
                      active
                        ? "bg-indigo-50 text-indigo-700"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </span>
                    {item.badge && item.badge > 0 ? (
                      <span className="bg-amber-500 text-white text-[11px] font-bold px-2 py-0.5 rounded-full">
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-100 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setShowChangePw(true);
                  setPwFeedback(null);
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100"
              >
                <KeyRound className="w-4 h-4" />
                Ganti Password
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold text-rose-600 bg-rose-50"
              >
                <LogOut className="w-4 h-4" />
                Keluar ({user.name})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-72 flex flex-col min-w-0">
        {/* Top Mobile Bar */}
        <header className="lg:hidden sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="p-2 rounded-xl text-slate-700 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-extrabold text-slate-900 text-sm">
              NusantaraHR
            </span>
          </div>
          <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full">
            {user.employee_code}
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === "dashboard" && (
            <DashboardHome
              user={user}
              settings={session.settings}
              todayAttendance={session.todayAttendance}
              announcements={session.announcements || []}
              summary={session.summary}
              onNavigate={handleNavigate}
            />
          )}

          {activeTab === "attendance" && (
            <AttendanceSection
              todayAttendance={session.todayAttendance}
              settings={session.settings}
              onUpdated={loadSession}
            />
          )}

          {activeTab === "leave" && (
            <RequestFormSection
              initialType={selectedLeaveType}
              user={user}
              onUpdated={loadSession}
            />
          )}

          {activeTab === "hrd" && user.role === "hrd" && (
            <HrdAdminSection
              currentUserId={user.id}
              settings={session.settings}
              onUpdated={loadSession}
            />
          )}
        </main>
      </div>

      {/* Change Password Modal */}
      {showChangePw && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-600" />
                <h4 className="font-bold text-slate-900">Ganti Password</h4>
              </div>
              <button
                type="button"
                onClick={() => setShowChangePw(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleChangePassword} className="p-6 space-y-4">
              {pwFeedback && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2 border ${
                    pwFeedback.type === "success"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : "bg-rose-50 border-rose-200 text-rose-700"
                  }`}
                >
                  {pwFeedback.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{pwFeedback.text}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password Saat Ini
                </label>
                <input
                  required
                  type="password"
                  value={pwForm.current_password}
                  onChange={(e) =>
                    setPwForm({ ...pwForm, current_password: e.target.value })
                  }
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password Baru (min. 6 karakter)
                </label>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={pwForm.new_password}
                  onChange={(e) =>
                    setPwForm({ ...pwForm, new_password: e.target.value })
                  }
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Konfirmasi Password Baru
                </label>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={pwForm.confirm_password}
                  onChange={(e) =>
                    setPwForm({ ...pwForm, confirm_password: e.target.value })
                  }
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowChangePw(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={pwSubmitting}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-xs font-bold cursor-pointer"
                >
                  {pwSubmitting ? "Menyimpan..." : "Simpan Password Baru"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
