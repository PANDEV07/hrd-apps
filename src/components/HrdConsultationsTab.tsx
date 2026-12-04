"use client";

import { useCallback, useEffect, useState } from "react";
import {
  EyeOff,
  MessageCircle,
  XCircle,
} from "lucide-react";
import type { HrConsultationRecord } from "@/lib/types";
import { formatDateID } from "@/lib/time";
import { fetchWithCache, getCached, invalidateCache } from "@/lib/clientCache";
import {
  ConsultationModeBadge,
  ConsultationStatusBadge,
} from "./StatusBadge";
import { HrCareChatModal } from "./HrCareChatModal";

interface HrdConsultationsTabProps {
  onFeedback: (fb: { type: "success" | "error"; text: string }) => void;
  onUpdated: () => void;
}

export function HrdConsultationsTab({
  onFeedback,
  onUpdated,
}: HrdConsultationsTabProps) {
  const [entryFilter, setEntryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const initialUrl =
    "/api/consultations?scope=all&entry_type=all&status=all";
  const initialCached = getCached<{ consultations?: HrConsultationRecord[] }>(
    initialUrl
  );
  const [items, setItems] = useState<HrConsultationRecord[]>(
    () => initialCached?.consultations || []
  );
  const [loading, setLoading] = useState(() => !initialCached);

  const [selected, setSelected] = useState<HrConsultationRecord | null>(null);

  const loadConsultations = useCallback(
    async (force = false) => {
      const params = new URLSearchParams({
        scope: "all",
        entry_type: entryFilter,
        status: statusFilter,
      });
      const url = `/api/consultations?${params.toString()}`;
      const cached = !force
        ? getCached<{ consultations?: HrConsultationRecord[] }>(url)
        : null;
      if (cached?.consultations) {
        setItems(cached.consultations);
        setLoading(false);
      } else if (!force) {
        setLoading(true);
      }
      try {
        const data = await fetchWithCache<{
          consultations?: HrConsultationRecord[];
        }>(url, { force });
        if (data?.consultations) {
          setItems(data.consultations);
        }
      } finally {
        setLoading(false);
      }
    },
    [entryFilter, statusFilter]
  );

  useEffect(() => {
    loadConsultations();
  }, [loadConsultations]);

  async function handleQuickClose(item: HrConsultationRecord) {
    const res = await fetch(`/api/consultations/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "close" }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback({
        type: "error",
        text: data.error || "Failed to close chat.",
      });
      return;
    }
    onFeedback({ type: "success", text: data.message });
    invalidateCache("/api/consultations");
    await loadConsultations(true);
    onUpdated();
  }

  const openCount = items.filter(
    (i) => i.status === "open" || i.status === "in_review"
  ).length;
  const scheduledCount = items.filter((i) => i.status === "scheduled").length;
  const anonCount = items.filter((i) => i.is_anonymous).length;

  return (
    <div className="space-y-5">
      {/* Compact Stats */}
      <div className="grid grid-cols-3 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4">
          <p className="text-[11px] font-semibold text-slate-500">
            Needs Attention
          </p>
          <p className="text-xl font-extrabold text-amber-600 mt-1">
            {openCount}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4">
          <p className="text-[11px] font-semibold text-slate-500">
            Scheduled Sessions
          </p>
          <p className="text-xl font-extrabold text-indigo-600 mt-1">
            {scheduledCount}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4">
          <p className="text-[11px] font-semibold text-slate-500">
            Anonymous Entries
          </p>
          <p className="text-xl font-extrabold text-purple-600 mt-1">
            {anonCount}
          </p>
        </div>
      </div>

      {/* Main Inbox Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              HR Care Inbox — Consultations &amp; Safe Talk
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Schedule 1-on-1 consultations and reply privately to employee
              feedback (including anonymous messages).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={entryFilter}
              onChange={(e) => setEntryFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 bg-white"
            >
              <option value="all">All Types</option>
              <option value="appointment">HR Appointments</option>
              <option value="feedback">Safe Talk / Feedback</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="in_review">In Review</option>
              <option value="scheduled">Scheduled</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                <th className="py-3 px-5">Sender</th>
                <th className="py-3 px-4">Type &amp; Mode</th>
                <th className="py-3 px-4">Subject &amp; Message</th>
                <th className="py-3 px-4">Schedule</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Loading HR Care inbox...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No consultations or feedback found.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3.5 px-5">
                      {item.is_anonymous ? (
                        <div className="flex items-center gap-2">
                          <span className="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                            <EyeOff className="w-3.5 h-3.5" />
                          </span>
                          <div>
                            <p className="font-bold text-purple-900 text-xs">
                              Anonymous Employee
                            </p>
                            <p className="text-[11px] text-purple-600">
                              Identity Hidden
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <p className="font-bold text-slate-900 text-xs">
                            {item.employee_name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {item.employee_code} • {item.department}
                          </p>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 space-y-1">
                      <div>
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            item.entry_type === "appointment"
                              ? "bg-indigo-50 text-indigo-700"
                              : "bg-pink-50 text-pink-700"
                          }`}
                        >
                          {item.entry_type === "appointment"
                            ? "Appointment"
                            : "Safe Talk / Feedback"}
                        </span>
                      </div>
                      <ConsultationModeBadge mode={item.mode} />
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <p className="font-bold text-slate-900 text-xs truncate">
                        {item.subject}
                      </p>
                      <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">
                        {item.message}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-600">
                      {item.entry_type === "appointment" ? (
                        <div>
                          <p className="font-semibold text-slate-800">
                            {formatDateID(
                              item.scheduled_date || item.preferred_date
                            )}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {item.scheduled_time || item.preferred_time || "-"}{" "}
                            WITA
                          </p>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          Async feedback
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <ConsultationStatusBadge status={item.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelected(item)}
                          className={`inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer ${
                            item.status !== "closed"
                              ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                              : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                          }`}
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          {item.status === "closed"
                            ? `View (${item.message_count ?? 1})`
                            : `Chat (${item.message_count ?? 1})`}
                        </button>
                        {item.status !== "closed" && (
                          <button
                            type="button"
                            title="Close Chat"
                            onClick={() => handleQuickClose(item)}
                            className="p-1.5 rounded-lg text-rose-600 bg-rose-50 hover:bg-rose-100 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Unlimited Two-Way HR Care Chat & Schedule Modal */}
      {selected && (
        <HrCareChatModal
          consultation={selected}
          viewerRole="hrd"
          onCloseModal={() => setSelected(null)}
          onChanged={() => {
            invalidateCache("/api/consultations");
            void loadConsultations(true);
            onUpdated();
          }}
        />
      )}
    </div>
  );
}
