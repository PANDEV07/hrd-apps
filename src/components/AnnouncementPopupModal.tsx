"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Megaphone,
  Pin,
  X,
} from "lucide-react";
import type { AnnouncementPriority, AnnouncementRecord } from "@/lib/types";
import { formatDateID } from "@/lib/time";
import {
  AnnouncementCategoryBadge,
  AnnouncementPriorityBadge,
} from "./StatusBadge";

interface AnnouncementPopupModalProps {
  announcements: AnnouncementRecord[];
  companyName: string;
  userName: string;
  onClose: () => void;
}

function getSafePriority(
  p: AnnouncementPriority | string | null | undefined
): AnnouncementPriority {
  if (p === "critical" || p === "warning" || p === "normal") return p;
  return "normal";
}

export function AnnouncementPopupModal({
  announcements,
  companyName,
  userName,
  onClose,
}: AnnouncementPopupModalProps) {
  const [filter, setFilter] = useState<"all" | AnnouncementPriority>("all");

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const counts = useMemo(() => {
    let critical = 0;
    let warning = 0;
    let normal = 0;
    for (const a of announcements) {
      const p = getSafePriority(a.priority);
      if (p === "critical") critical += 1;
      else if (p === "warning") warning += 1;
      else normal += 1;
    }
    return { critical, warning, normal };
  }, [announcements]);

  const highestPriority: AnnouncementPriority =
    counts.critical > 0
      ? "critical"
      : counts.warning > 0
        ? "warning"
        : "normal";

  const filteredAnnouncements = useMemo(() => {
    if (filter === "all") return announcements;
    return announcements.filter((a) => getSafePriority(a.priority) === filter);
  }, [announcements, filter]);

  const headerStyle =
    highestPriority === "critical"
      ? "bg-gradient-to-r from-rose-600 via-red-600 to-rose-700"
      : highestPriority === "warning"
        ? "bg-gradient-to-r from-amber-500 via-amber-600 to-orange-600"
        : "bg-gradient-to-r from-indigo-600 via-indigo-700 to-blue-700";

  const HeaderIcon =
    highestPriority === "critical"
      ? AlertOctagon
      : highestPriority === "warning"
        ? AlertTriangle
        : Megaphone;

  const headerHeadline =
    highestPriority === "critical"
      ? "Critical Company Announcement"
      : highestPriority === "warning"
        ? "Important Warning Notice"
        : "Company Announcements";

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3.5 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Company Announcements"
    >
      <div
        className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Status-Aware Header */}
        <div className={`${headerStyle} px-5 py-4 sm:px-6 sm:py-5 text-white`}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0 mt-0.5">
                <HeaderIcon className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
                  {companyName} • Welcome, {userName}
                </p>
                <h2 className="text-lg sm:text-xl font-extrabold leading-tight mt-0.5">
                  {headerHeadline}
                </h2>
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  {counts.critical > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 text-[11px] font-bold text-white">
                      <AlertOctagon className="w-3 h-3" />
                      {counts.critical} Critical
                    </span>
                  )}
                  {counts.warning > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 text-[11px] font-bold text-white">
                      <AlertTriangle className="w-3 h-3" />
                      {counts.warning} Warning
                    </span>
                  )}
                  {counts.normal > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 text-[11px] font-bold text-white">
                      {counts.normal} Normal
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close announcements popup"
              className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Optional Status Filter Bar */}
        {announcements.length > 1 && (
          <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: `All (${announcements.length})` },
                { id: "critical", label: `Critical (${counts.critical})` },
                { id: "warning", label: `Warning (${counts.warning})` },
                { id: "normal", label: `Normal (${counts.normal})` },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    active
                      ? tab.id === "critical"
                        ? "bg-rose-600 text-white"
                        : tab.id === "warning"
                          ? "bg-amber-500 text-white"
                          : tab.id === "normal"
                            ? "bg-emerald-600 text-white"
                            : "bg-indigo-600 text-white"
                      : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Announcements Feed */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {filteredAnnouncements.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No announcements matching this status filter.
            </div>
          ) : (
            filteredAnnouncements.map((ann) => {
              const priority = getSafePriority(ann.priority);
              const cardBorderStyle =
                priority === "critical"
                  ? "border-rose-200 border-l-4 border-l-rose-600 bg-rose-50/40"
                  : priority === "warning"
                    ? "border-amber-200 border-l-4 border-l-amber-500 bg-amber-50/40"
                    : "border-slate-200 border-l-4 border-l-emerald-500 bg-white";

              return (
                <article
                  key={ann.id}
                  className={`rounded-xl border p-4 transition ${cardBorderStyle}`}
                >
                  <div className="flex flex-wrap items-center gap-1.5 mb-2">
                    <AnnouncementPriorityBadge priority={priority} />
                    <AnnouncementCategoryBadge category={ann.category} />
                    {ann.is_pinned && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                        <Pin className="w-2.5 h-2.5" />
                        Pinned
                      </span>
                    )}
                    <span className="text-[11px] text-slate-400 ml-auto">
                      {formatDateID(ann.created_at)}
                      {ann.author_name ? ` • ${ann.author_name}` : ""}
                    </span>
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {ann.title}
                  </h3>
                  <p className="text-xs sm:text-[13px] text-slate-600 mt-1.5 whitespace-pre-wrap leading-relaxed">
                    {ann.content}
                  </p>
                </article>
              );
            })
          )}
        </div>

        {/* Footer Action */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between gap-3">
          <p className="text-[11px] text-slate-500">
            You can view all announcements anytime on the Dashboard.
          </p>
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer shrink-0 ${
              highestPriority === "critical"
                ? "bg-rose-600 hover:bg-rose-700"
                : highestPriority === "warning"
                  ? "bg-amber-600 hover:bg-amber-700"
                  : "bg-indigo-600 hover:bg-indigo-700"
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            Acknowledge &amp; Continue
          </button>
        </div>
      </div>
    </div>
  );
}
