"use client";

import { useEffect, useRef, useState } from "react";
import {
  Banknote,
  Briefcase,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Contrast,
  HeartHandshake,
  KeyRound,
  LogOut,
  Mail,
  Monitor,
  Moon,
  Sun,
  User,
  Users,
  X,
} from "lucide-react";
import type { UserProfile } from "@/lib/types";
import { formatRupiah } from "@/lib/types";
import {
  applyTheme,
  getStoredTheme,
  type ThemePreference,
} from "@/lib/theme";
import type { PortalTab } from "./DashboardHome";

interface UserProfileMenuProps {
  user: UserProfile;
  companyName: string;
  onNavigate: (tab: PortalTab) => void;
  onOpenChangePassword: () => void;
  onLogout: () => void;
}

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

export function UserProfileMenu({
  user,
  companyName,
  onNavigate,
  onOpenChangePassword,
  onLogout,
}: UserProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [theme, setTheme] = useState<ThemePreference>("light");
  const [showProfileModal, setShowProfileModal] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const initial = getStoredTheme();
    setTheme(initial);
    applyTheme(initial);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemChange = () => {
      if (getStoredTheme() === "system") {
        applyTheme("system");
      }
    };
    media.addEventListener("change", handleSystemChange);
    return () => media.removeEventListener("change", handleSystemChange);
  }, []);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
        setThemeOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        setThemeOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  function handleSelectTheme(next: ThemePreference) {
    setTheme(next);
    applyTheme(next);
  }

  const initials = user.name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  const remainingLeave = Math.max(
    0,
    user.annual_leave_quota - user.annual_leave_used
  );

  return (
    <>
      <div ref={menuRef} className="relative">
        {/* Trigger Pill (Matches Image 2) */}
        <button
          type="button"
          onClick={() => {
            setOpen((v) => !v);
            if (open) setThemeOpen(false);
          }}
          aria-expanded={open}
          aria-haspopup="menu"
          className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl border transition cursor-pointer ${
            open
              ? "bg-indigo-50/70 border-indigo-400 ring-2 ring-indigo-500/20"
              : "bg-slate-50 border-slate-200/80 hover:border-slate-300 hover:bg-slate-100/70"
          }`}
        >
          <div className="relative shrink-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shadow-xs">
              {initials}
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />
          </div>
          <div className="min-w-0 text-left leading-tight">
            <p className="text-xs font-bold text-slate-900 truncate max-w-[160px]">
              {user.name}
            </p>
            <p className="text-[10px] text-slate-500 truncate max-w-[160px]">
              {user.role === "hrd" ? "HR Admin" : user.position}
            </p>
          </div>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
              open ? "rotate-180 text-indigo-600" : ""
            }`}
          />
        </button>

        {/* Dropdown Menu (Matches Image 1 Style) */}
        {open && (
          <div
            role="menu"
            className="absolute right-0 mt-2 w-72 bg-white rounded-2xl shadow-2xl border border-slate-200/90 overflow-hidden z-50"
          >
            {/* User Header Section */}
            <div className="p-4 bg-slate-50/80 border-b border-slate-100 flex items-center gap-3">
              <div className="relative shrink-0">
                <div className="w-11 h-11 rounded-full bg-indigo-600 text-white font-extrabold text-sm flex items-center justify-center shadow-xs">
                  {initials}
                </div>
                <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-slate-900 truncate">
                  {user.name}
                </p>
                <p className="text-xs text-slate-500 truncate">{user.email}</p>
                <p className="text-[10px] font-semibold text-indigo-600 mt-0.5 truncate">
                  {user.employee_code} • {user.position}
                </p>
              </div>
            </div>

            {/* Section 1: Account & Appearance */}
            <div className="py-1.5 border-b border-slate-100">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  setShowProfileModal(true);
                }}
                className="w-full px-4 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100/80 hover:text-slate-900 flex items-center gap-3 transition cursor-pointer"
              >
                <User className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Profile</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onOpenChangePassword();
                }}
                className="w-full px-4 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100/80 hover:text-slate-900 flex items-center gap-3 transition cursor-pointer"
              >
                <KeyRound className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Change password</span>
              </button>

              {/* Theme Expandable Row */}
              <div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => setThemeOpen((v) => !v)}
                  className="w-full px-4 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100/80 hover:text-slate-900 flex items-center justify-between transition cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Contrast className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>Theme</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 capitalize">
                    {theme}
                    <ChevronRight
                      className={`w-3.5 h-3.5 transition-transform ${
                        themeOpen ? "rotate-90 text-indigo-600" : ""
                      }`}
                    />
                  </span>
                </button>

                {themeOpen && (
                  <div className="mx-3 mb-2 mt-0.5 p-1.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-0.5">
                    {THEME_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const active = theme === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleSelectTheme(opt.value)}
                          className={`w-full px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-between transition cursor-pointer ${
                            active
                              ? "bg-indigo-50 text-indigo-700"
                              : "text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon className="w-3.5 h-3.5" />
                            {opt.label}
                          </span>
                          {active && <Check className="w-3.5 h-3.5" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Section 2: Workspace Shortcuts */}
            <div className="py-1.5 border-b border-slate-100">
              <p className="px-4 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {companyName || "NusantaraHR"}
              </p>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onNavigate("attendance");
                }}
                className="w-full px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100/80 flex items-center justify-between transition cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <Clock className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>My attendance</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onNavigate("payslip");
                }}
                className="w-full px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100/80 flex items-center justify-between transition cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <Banknote className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>My payslips</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onNavigate("care");
                }}
                className="w-full px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100/80 flex items-center justify-between transition cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <HeartHandshake className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>HR Care &amp; Safe Talk</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              </button>
            </div>

            {/* Section 3: Session Actions */}
            <div className="py-1.5">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onLogout();
                }}
                className="w-full px-4 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100/80 hover:text-slate-900 flex items-center gap-3 transition cursor-pointer"
              >
                <Users className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Switch account</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onLogout();
                }}
                className="w-full px-4 py-2.5 text-left text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-3 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Log out</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* My Profile Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h4 className="font-bold text-slate-900 text-sm">My Profile</h4>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-indigo-600 text-white font-extrabold text-lg flex items-center justify-center shrink-0">
                  {initials}
                </div>
                <div className="min-w-0">
                  <h5 className="font-extrabold text-slate-900 text-base truncate">
                    {user.name}
                  </h5>
                  <p className="text-xs text-slate-500 truncate">
                    {user.position} • {user.department}
                  </p>
                  <span className="inline-flex mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700">
                    {user.employee_code}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" /> Email
                  </span>
                  <span className="font-semibold text-slate-900 truncate">
                    {user.email}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" /> Department
                  </span>
                  <span className="font-semibold text-slate-900">
                    {user.department}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 inline-flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5" /> Reports To
                  </span>
                  <span className="font-semibold text-slate-900">
                    {user.manager_name || "Top Level"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" /> Annual Leave Left
                  </span>
                  <span className="font-bold text-indigo-600">
                    {remainingLeave} / {user.annual_leave_quota} day(s)
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70">
                  <span className="text-slate-500 inline-flex items-center gap-1.5">
                    <Banknote className="w-3.5 h-3.5" /> Base + Allowance
                  </span>
                  <span className="font-bold text-slate-900">
                    {formatRupiah(
                      Number(user.base_salary || 0) +
                        Number(user.allowance || 0)
                    )}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileModal(false);
                    onOpenChangePassword();
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Change Password
                </button>
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
