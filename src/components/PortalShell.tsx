"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Calendar,
  Camera,
  Clock,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Stethoscope,
  X,
} from "lucide-react";
import type {
  AttendanceRecord,
  CompanySettings,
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
  const [mobileOpen, setMobileOpen] = useState(false);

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

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setActiveTab("dashboard");
    await loadSession();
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
    { id: "cuti", label: "Pengajuan Cuti", icon: Calendar },
    { id: "sakit", label: "Pengajuan Sakit", icon: Stethoscope },
    { id: "izin", label: "Izin Pulang / Terlambat", icon: Clock },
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
                onClick={() => setActiveTab(item.id)}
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

        <div className="p-4 border-t border-slate-100">
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200/70 mb-2.5">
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
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar Akun
          </button>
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
                      setActiveTab(item.id);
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
            <div className="p-4 border-t border-slate-100">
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
              summary={session.summary}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === "attendance" && (
            <AttendanceSection
              todayAttendance={session.todayAttendance}
              settings={session.settings}
              onUpdated={loadSession}
            />
          )}

          {activeTab === "cuti" && (
            <RequestFormSection
              mode="cuti"
              user={user}
              onUpdated={loadSession}
            />
          )}

          {activeTab === "sakit" && (
            <RequestFormSection
              mode="sakit"
              user={user}
              onUpdated={loadSession}
            />
          )}

          {activeTab === "izin" && (
            <RequestFormSection
              mode="izin"
              user={user}
              onUpdated={loadSession}
            />
          )}

          {activeTab === "hrd" && user.role === "hrd" && (
            <HrdAdminSection
              settings={session.settings}
              onUpdated={loadSession}
            />
          )}
        </main>
      </div>
    </div>
  );
}
