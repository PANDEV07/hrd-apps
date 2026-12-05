"use client";

import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertCircle,
  Banknote,
  BookOpen,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  GitFork,
  HeartHandshake,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import type {
  AnnouncementRecord,
  AttendanceRecord,
  CompanySettings,
  PayrollRecord,
  RequestType,
  UserProfile,
} from "@/lib/types";
import { getJakartaDateString } from "@/lib/time";
import { clearAllCache, prefetchUrl } from "@/lib/clientCache";
import { applyTheme, getStoredTheme, type ThemePreference } from "@/lib/theme";
import { LoginView } from "./LoginView";
import { DashboardHome, type PortalTab } from "./DashboardHome";
import { AttendanceSection } from "./AttendanceSection";
import { RequestFormSection } from "./RequestFormSection";
import { PayslipSection } from "./PayslipSection";
import { PoliciesSection } from "./PoliciesSection";
import { OrgTeamSection } from "./OrgTeamSection";
import { HrCareSection } from "./HrCareSection";
import { NotificationBell } from "./NotificationBell";
import { UserProfileMenu } from "./UserProfileMenu";
import { AnnouncementPopupModal } from "./AnnouncementPopupModal";
import type { HrdSubTab } from "./HrdAdminSection";

const HrdAdminSection = dynamic(
  () => import("./HrdAdminSection").then((m) => m.HrdAdminSection),
  {
    loading: () => (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-sm text-slate-400">
        Loading HR Admin Console...
      </div>
    ),
  }
);

interface SessionData {
  databaseConfigured: boolean;
  user: UserProfile | null;
  settings: CompanySettings | null;
  todayAttendance: AttendanceRecord | null;
  announcements?: AnnouncementRecord[];
  latestPayslip?: PayrollRecord | null;
  summary: {
    myPendingRequests: number;
    unreadNotifications?: number;
    monthAttendance: {
      total_days: number;
      on_time_days: number;
      late_days: number;
    };
    team?: {
      directReportsCount: number;
      pendingRequests: number;
      pendingAttendances: number;
    };
    hrd: {
      pendingRequests: number;
      pendingAttendances?: number;
      openConsultations?: number;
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
  const [orgSubTab, setOrgSubTab] = useState<"org" | "requests" | "attendance">(
    "org"
  );
  const [hrdSubTab, setHrdSubTab] = useState<HrdSubTab>("approvals");
  const [notifRefreshKey, setNotifRefreshKey] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileTheme, setMobileTheme] = useState<ThemePreference>("light");
  const [showAnnouncementPopup, setShowAnnouncementPopup] = useState(false);
  const justLoggedInRef = useRef(false);
  const ANN_POPUP_DISMISSED_KEY = "hrd_ann_popup_dismissed_uid";

  useEffect(() => {
    setMobileTheme(getStoredTheme());
  }, []);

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
        setNotifRefreshKey((k) => k + 1);
      } else {
        setSession({
          databaseConfigured: true,
          user: null,
          settings: null,
          todayAttendance: null,
          announcements: [],
          latestPayslip: null,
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

  // Show Announcement Popup automatically on Dashboard after user login (or fresh session)
  useEffect(() => {
    const uid = session?.user?.id;
    const count = session?.announcements?.length ?? 0;
    if (!uid || count === 0) return;

    if (justLoggedInRef.current) {
      justLoggedInRef.current = false;
      setShowAnnouncementPopup(true);
      return;
    }

    try {
      const dismissedUid = window.sessionStorage.getItem(ANN_POPUP_DISMISSED_KEY);
      if (dismissedUid !== String(uid)) {
        setShowAnnouncementPopup(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [session?.user?.id, session?.announcements?.length]);

  function handleDismissAnnouncementPopup() {
    setShowAnnouncementPopup(false);
    if (session?.user?.id) {
      try {
        window.sessionStorage.setItem(
          ANN_POPUP_DISMISSED_KEY,
          String(session.user.id)
        );
      } catch {
        // ignore storage errors
      }
    }
  }

  const prefetchTabData = useCallback(
    (tab: PortalTab) => {
      if (!session?.user) return;
      const month = getJakartaDateString().slice(0, 7);
      const year = month.slice(0, 4);
      if (tab === "attendance") {
        prefetchUrl(`/api/attendance?scope=mine&month=${encodeURIComponent(month)}`);
      } else if (tab === "leave") {
        prefetchUrl("/api/requests?scope=mine");
        prefetchUrl(`/api/holidays?year=${encodeURIComponent(year)}`);
      } else if (tab === "payslip") {
        prefetchUrl("/api/payrolls?scope=mine");
      } else if (tab === "policies") {
        prefetchUrl("/api/documents?scope=published");
      } else if (tab === "care") {
        prefetchUrl("/api/consultations?scope=mine");
      } else if (tab === "org") {
        prefetchUrl("/api/org");
        if ((session.summary?.team?.directReportsCount || 0) > 0) {
          prefetchUrl("/api/requests?scope=team");
          prefetchUrl(`/api/attendance?scope=team&month=${encodeURIComponent(month)}`);
        }
      } else if (tab === "hrd" && session.user.role === "hrd") {
        prefetchUrl("/api/requests?scope=all&type=all&status=all");
        prefetchUrl(`/api/attendance?scope=all&month=${encodeURIComponent(month)}`);
        prefetchUrl("/api/employees");
        prefetchUrl("/api/consultations?scope=all&entry_type=all&status=all");
      }
    },
    [session?.user, session?.summary?.team?.directReportsCount]
  );

  // Warm up primary menu data quietly in the background after login so switching tabs is instant
  useEffect(() => {
    if (!session?.user) return;
    const month = getJakartaDateString().slice(0, 7);
    const year = month.slice(0, 4);
    const timer = setTimeout(() => {
      prefetchUrl(`/api/attendance?scope=mine&month=${encodeURIComponent(month)}`);
      prefetchUrl("/api/requests?scope=mine");
      prefetchUrl(`/api/holidays?year=${encodeURIComponent(year)}`);
      prefetchUrl("/api/payrolls?scope=mine");
      prefetchUrl("/api/documents?scope=published");
      prefetchUrl("/api/consultations?scope=mine");
      prefetchUrl("/api/org");
      if ((session.summary?.team?.directReportsCount || 0) > 0) {
        prefetchUrl("/api/requests?scope=team");
      }
      if (session.user?.role === "hrd") {
        prefetchUrl("/api/requests?scope=all&type=all&status=all");
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [session?.user, session?.summary?.team?.directReportsCount]);

  function handleNavigate(
    tab: PortalTab,
    leaveType?: RequestType,
    targetOrgTab?: "org" | "requests" | "attendance",
    targetHrdTab?: HrdSubTab
  ) {
    startTransition(() => {
      if (leaveType) {
        setSelectedLeaveType(leaveType);
      }
      if (targetOrgTab) {
        setOrgSubTab(targetOrgTab);
      } else if (tab === "org") {
        setOrgSubTab("org");
      }
      if (targetHrdTab) {
        setHrdSubTab(targetHrdTab);
      }
      setActiveTab(tab);
    });
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
  }

  function handleNotificationNavigate(tab: PortalTab, subTab?: string | null) {
    if (
      tab === "org" &&
      (subTab === "org" || subTab === "requests" || subTab === "attendance")
    ) {
      handleNavigate("org", undefined, subTab);
      return;
    }
    if (
      tab === "hrd" &&
      (subTab === "approvals" ||
        subTab === "attendance" ||
        subTab === "payroll" ||
        subTab === "consultations" ||
        subTab === "documents" ||
        subTab === "employees" ||
        subTab === "announcements")
    ) {
      handleNavigate("hrd", undefined, undefined, subTab);
      return;
    }
    handleNavigate(tab);
  }

  async function handleLogout() {
    clearAllCache();
    setShowAnnouncementPopup(false);
    try {
      window.sessionStorage.removeItem(ANN_POPUP_DISMISSED_KEY);
    } catch {
      // ignore storage errors
    }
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
        text: "New password confirmation does not match.",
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
          text: data.error || "Failed to update password.",
        });
        return;
      }
      setPwFeedback({
        type: "success",
        text: data.message || "Password updated successfully.",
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
          Loading HR Portal...
        </p>
      </div>
    );
  }

  if (!session?.user) {
    return (
      <LoginView
        databaseConfigured={session?.databaseConfigured ?? true}
        onLoginSuccess={() => {
          clearAllCache();
          justLoggedInRef.current = true;
          setActiveTab("dashboard");
          try {
            window.sessionStorage.removeItem(ANN_POPUP_DISMISSED_KEY);
          } catch {
            // ignore storage errors
          }
          loadSession();
        }}
      />
    );
  }

  const user = session.user;

  const navItems: Array<{
    id: PortalTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    hrdOnly?: boolean;
  }> = [
    {
      id: "dashboard",
      label: "Dashboard",
      shortLabel: "Home",
      icon: LayoutDashboard,
    },
    {
      id: "attendance",
      label: "Attendance",
      shortLabel: "Attend",
      icon: Camera,
    },
    {
      id: "leave",
      label: "Requests",
      shortLabel: "Requests",
      icon: Calendar,
    },
    {
      id: "payslip",
      label: "Payslips",
      shortLabel: "Payslips",
      icon: Banknote,
    },
    {
      id: "policies",
      label: "SOP & PP",
      shortLabel: "SOP/PP",
      icon: BookOpen,
    },
    {
      id: "care",
      label: "HR Care",
      shortLabel: "HR Care",
      icon: HeartHandshake,
    },
    {
      id: "org",
      label:
        (session.summary?.team?.directReportsCount || 0) > 0
          ? "Team & Org"
          : "Organization",
      shortLabel:
        (session.summary?.team?.directReportsCount || 0) > 0 ? "Team" : "Org",
      icon: GitFork,
      badge:
        (session.summary?.team?.pendingRequests || 0) +
        (session.summary?.team?.pendingAttendances || 0),
    },
    {
      id: "hrd",
      label: "HR Admin",
      shortLabel: "Admin",
      icon: ShieldCheck,
      badge:
        (session.summary?.hrd?.pendingRequests || 0) +
        (session.summary?.hrd?.pendingAttendances || 0) +
        (session.summary?.hrd?.openConsultations || 0),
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
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200/80 z-30">
        <div className="px-4 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <Building2 className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <p className="font-extrabold text-sm text-slate-900 tracking-tight truncate">
                NusantaraHR
              </p>
              <p className="text-[11px] font-medium text-slate-500 truncate">
                {session.settings?.company_name || "HR Portal"}
              </p>
            </div>
          </div>
          <div className="shrink-0">
            <NotificationBell
              initialUnreadCount={session.summary?.unreadNotifications ?? 0}
              refreshKey={notifRefreshKey}
              align="left"
              onNavigateTarget={handleNotificationNavigate}
            />
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => prefetchTabData(item.id)}
                onFocus={() => prefetchTabData(item.id)}
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-semibold text-left whitespace-nowrap transition cursor-pointer ${
                  active
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? "text-indigo-600" : "text-slate-400"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge && item.badge > 0 ? (
                  <span className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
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
            <div className="p-4 border-b border-slate-100 flex items-center gap-3 bg-slate-50">
              <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 truncate">
                  {user.name}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {user.employee_code} • {user.position}
                </p>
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
                    onClick={() => {
                      handleNavigate(item.id);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-semibold ${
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
            <div className="p-4 border-t border-slate-100 space-y-2.5">
              {/* Mobile Theme Switcher */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100">
                {(
                  [
                    { id: "light", label: "Light", icon: Sun },
                    { id: "dark", label: "Dark", icon: Moon },
                    { id: "system", label: "System", icon: Monitor },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  const active = mobileTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setMobileTheme(t.id);
                        applyTheme(t.id);
                      }}
                      className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? "bg-white text-indigo-700 shadow-xs"
                          : "text-slate-600"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>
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
                Change Password
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold text-rose-600 bg-rose-50"
              >
                <LogOut className="w-4 h-4" />
                Sign Out ({user.name})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Desktop Top Bar with Clickable User Profile Dropdown on Top Right */}
        <header className="no-print hidden lg:flex sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-6 py-2.5 items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-slate-900 leading-tight truncate">
              {visibleNavItems.find((n) => n.id === activeTab)?.label ||
                "Dashboard"}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {session.settings?.company_name || "NusantaraHR"} • {user.department}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <UserProfileMenu
              user={user}
              companyName={session.settings?.company_name || "NusantaraHR"}
              onNavigate={(tab) => handleNavigate(tab)}
              onOpenChangePassword={() => {
                setShowChangePw(true);
                setPwFeedback(null);
              }}
              onLogout={handleLogout}
            />
          </div>
        </header>

        {/* Top Mobile Bar */}
        <header className="lg:hidden sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="p-2 rounded-xl text-slate-700 hover:bg-slate-100 active:scale-95 shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="font-extrabold text-slate-900 text-sm leading-tight truncate">
                {session.settings?.company_name || "NusantaraHR"}
              </p>
              <p className="text-[10px] text-slate-500 truncate">
                {user.name} ({user.employee_code})
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate("attendance")}
              className="text-xs font-bold text-white bg-indigo-600 active:bg-indigo-700 px-3 py-1.5 rounded-xl inline-flex items-center gap-1.5 shadow-xs"
            >
              <Camera className="w-3.5 h-3.5" />
              Clock In
            </button>
            <NotificationBell
              initialUnreadCount={session.summary?.unreadNotifications ?? 0}
              refreshKey={notifRefreshKey}
              onNavigateTarget={handleNotificationNavigate}
            />
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-5 lg:p-6 pb-24 lg:pb-8 max-w-6xl w-full mx-auto">
          {activeTab === "dashboard" && (
            <DashboardHome
              user={user}
              settings={session.settings}
              todayAttendance={session.todayAttendance}
              announcements={session.announcements || []}
              latestPayslip={session.latestPayslip ?? null}
              summary={session.summary}
              onNavigate={handleNavigate}
              onOpenAnnouncementPopup={() => setShowAnnouncementPopup(true)}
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

          {activeTab === "payslip" && (
            <PayslipSection user={user} settings={session.settings} />
          )}

          {activeTab === "policies" && <PoliciesSection user={user} />}

          {activeTab === "care" && (
            <HrCareSection user={user} onUpdated={loadSession} />
          )}

          {activeTab === "org" && (
            <OrgTeamSection
              user={user}
              directReportsCount={
                session.summary?.team?.directReportsCount || 0
              }
              initialSubTab={orgSubTab}
              onUpdated={loadSession}
            />
          )}

          {activeTab === "hrd" && user.role === "hrd" && (
            <HrdAdminSection
              currentUserId={user.id}
              currentUserPosition={user.position}
              settings={session.settings}
              initialSubTab={hrdSubTab}
              onUpdated={loadSession}
            />
          )}
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_20px_rgba(15,23,42,0.06)] pb-[env(safe-area-inset-bottom)]">
          <div
            className="grid px-1 py-1.5"
            style={{
              gridTemplateColumns: `repeat(${visibleNavItems.length}, minmax(0, 1fr))`,
            }}
          >
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onTouchStart={() => prefetchTabData(item.id)}
                  onClick={() => handleNavigate(item.id)}
                  className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl transition active:scale-95 ${
                    active ? "text-indigo-600" : "text-slate-500"
                  }`}
                >
                  <div
                    className={`p-1.5 rounded-xl transition ${
                      active ? "bg-indigo-50" : ""
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span
                    className={`text-[10px] mt-0.5 leading-none ${
                      active ? "font-extrabold" : "font-semibold"
                    }`}
                  >
                    {item.shortLabel}
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute top-1 right-1/4 bg-amber-500 text-white text-[9px] font-bold min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Dashboard Login Announcement Popup */}
      {showAnnouncementPopup &&
        activeTab === "dashboard" &&
        (session.announcements?.length ?? 0) > 0 && (
          <AnnouncementPopupModal
            announcements={session.announcements || []}
            companyName={session.settings?.company_name || "NusantaraHR"}
            userName={user.name}
            onClose={handleDismissAnnouncementPopup}
          />
        )}

      {/* Change Password Modal */}
      {showChangePw && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-600" />
                <h4 className="font-bold text-slate-900">Change Password</h4>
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
                  Current Password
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
                  New Password (min. 6 characters)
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
                  Confirm New Password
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
                  Close
                </button>
                <button
                  type="submit"
                  disabled={pwSubmitting}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-xs font-bold cursor-pointer"
                >
                  {pwSubmitting ? "Saving..." : "Update Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
