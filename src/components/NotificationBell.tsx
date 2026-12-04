"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Banknote,
  Bell,
  Calendar,
  Camera,
  CheckCheck,
  ChevronRight,
  HeartHandshake,
  Megaphone,
} from "lucide-react";
import type { NotificationCategory, NotificationRecord } from "@/lib/types";
import { fetchWithCache, getCached, invalidateCache } from "@/lib/clientCache";
import type { PortalTab } from "./DashboardHome";

interface NotificationBellProps {
  initialUnreadCount: number;
  refreshKey: number;
  align?: "left" | "right";
  onNavigateTarget: (tab: PortalTab, subTab?: string | null) => void;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs) || diffMs < 60_000) return "Just now";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(new Date(iso));
}

const CATEGORY_ICON: Record<
  NotificationCategory,
  {
    icon: React.ComponentType<{ className?: string }>;
    style: string;
  }
> = {
  request: { icon: Calendar, style: "bg-indigo-50 text-indigo-600" },
  attendance: { icon: Camera, style: "bg-emerald-50 text-emerald-600" },
  care: { icon: HeartHandshake, style: "bg-pink-50 text-pink-600" },
  payroll: { icon: Banknote, style: "bg-sky-50 text-sky-600" },
  announcement: { icon: Megaphone, style: "bg-amber-50 text-amber-600" },
  general: { icon: Bell, style: "bg-slate-100 text-slate-600" },
};

const VALID_TABS: PortalTab[] = [
  "dashboard",
  "attendance",
  "leave",
  "payslip",
  "policies",
  "care",
  "org",
  "hrd",
];

export function NotificationBell({
  initialUnreadCount,
  refreshKey,
  align = "right",
  onNavigateTarget,
}: NotificationBellProps) {
  const url = "/api/notifications";
  const cachedInit = getCached<{
    notifications?: NotificationRecord[];
    unreadCount?: number;
  }>(url);

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRecord[]>(
    () => cachedInit?.notifications || []
  );
  const [unreadCount, setUnreadCount] = useState<number>(
    () => cachedInit?.unreadCount ?? initialUnreadCount
  );
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setUnreadCount(initialUnreadCount);
  }, [initialUnreadCount]);

  const loadNotifications = useCallback(
    async (force = false) => {
      if (!force) {
        const cached = getCached<{
          notifications?: NotificationRecord[];
          unreadCount?: number;
        }>(url);
        if (cached?.notifications) {
          setItems(cached.notifications);
          if (typeof cached.unreadCount === "number") {
            setUnreadCount(cached.unreadCount);
          }
        } else {
          setLoading(true);
        }
      }
      try {
        const data = await fetchWithCache<{
          notifications?: NotificationRecord[];
          unreadCount?: number;
        }>(url, { force, ttlMs: 10_000 });
        if (data?.notifications) {
          setItems(data.notifications);
          setUnreadCount(data.unreadCount ?? 0);
        }
      } finally {
        setLoading(false);
      }
    },
    [url]
  );

  // Refresh notifications when actions occur elsewhere in the portal
  useEffect(() => {
    if (refreshKey > 0) {
      invalidateCache(url);
      if (open) {
        loadNotifications(true);
      }
    }
  }, [refreshKey, open, loadNotifications, url]);

  // Close popover on outside click or Escape key
  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  function handleToggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      loadNotifications(true);
    }
  }

  async function handleMarkAllRead() {
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    invalidateCache(url);
    await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mark_all_read" }),
    });
  }

  function handleClickItem(item: NotificationRecord) {
    if (!item.is_read) {
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      invalidateCache(url);
      void fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
    }
    setOpen(false);
    const safeTab: PortalTab = VALID_TABS.includes(item.target_tab as PortalTab)
      ? (item.target_tab as PortalTab)
      : "dashboard";
    onNavigateTarget(safeTab, item.target_sub_tab);
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onMouseEnter={() => {
          if (!open) void loadNotifications(false);
        }}
        onClick={handleToggle}
        aria-label="Notifications"
        className={`relative p-2 rounded-xl border transition cursor-pointer active:scale-95 ${
          open
            ? "bg-indigo-50 border-indigo-300 text-indigo-700"
            : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
        }`}
      >
        <Bell className="w-4.5 h-4.5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center shadow-xs ring-2 ring-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className={`absolute mt-2 w-80 sm:w-96 max-w-[calc(100vw-1.5rem)] bg-white rounded-2xl shadow-2xl border border-slate-200/90 overflow-hidden z-50 ${
            align === "left" ? "left-0" : "right-0"
          }`}
        >
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/70">
            <div className="flex items-center gap-2">
              <h3 className="text-xs sm:text-sm font-extrabold text-slate-900">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100">
            {loading && items.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Loading notifications...
              </div>
            ) : items.length === 0 ? (
              <div className="py-10 px-6 text-center">
                <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-600">
                  No notifications yet
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Approvals, submissions, payslips, and HR Care updates will
                  appear here.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const meta =
                  CATEGORY_ICON[item.category] || CATEGORY_ICON.general;
                const Icon = meta.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleClickItem(item)}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-slate-50 transition cursor-pointer ${
                      !item.is_read ? "bg-indigo-50/40" : "bg-white"
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${meta.style}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={`text-xs truncate ${
                            !item.is_read
                              ? "font-extrabold text-slate-900"
                              : "font-semibold text-slate-700"
                          }`}
                        >
                          {item.title}
                        </p>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatRelativeTime(item.created_at)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2 leading-relaxed">
                        {item.message}
                      </p>
                    </div>
                    <div className="flex flex-col items-center justify-center gap-1.5 shrink-0 self-center">
                      {!item.is_read && (
                        <span className="w-2 h-2 rounded-full bg-indigo-600" />
                      )}
                      <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
