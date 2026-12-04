"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CalendarClock,
  Check,
  Eye,
  EyeOff,
  HeartHandshake,
  Shield,
  X,
} from "lucide-react";
import type {
  ConsultationStatus,
  HrConsultationRecord,
} from "@/lib/types";
import { MEETING_CHANNEL_LABELS } from "@/lib/types";
import { formatDateID } from "@/lib/time";
import { fetchWithCache, getCached, invalidateCache } from "@/lib/clientCache";
import {
  ConsultationModeBadge,
  ConsultationStatusBadge,
} from "./StatusBadge";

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
  const [formStatus, setFormStatus] = useState<ConsultationStatus>("in_review");
  const [hrResponse, setHrResponse] = useState("");
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [meetingRoom, setMeetingRoom] = useState("");
  const [saving, setSaving] = useState(false);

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

  function openModal(item: HrConsultationRecord) {
    setSelected(item);
    setFormStatus(
      item.status === "open"
        ? item.entry_type === "appointment"
          ? "scheduled"
          : "resolved"
        : item.status
    );
    setHrResponse(item.hr_response || "");
    setScheduledDate(item.scheduled_date || item.preferred_date || "");
    setScheduledTime(item.scheduled_time || item.preferred_time || "");
    setMeetingRoom(item.meeting_link_or_room || "");
  }

  async function handleSaveResponse(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/consultations/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: formStatus,
          hr_response: hrResponse,
          scheduled_date:
            selected.entry_type === "appointment" ? scheduledDate || null : null,
          scheduled_time:
            selected.entry_type === "appointment" ? scheduledTime || null : null,
          meeting_link_or_room:
            selected.entry_type === "appointment" ? meetingRoom || null : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFeedback({
          type: "error",
          text: data.error || "Failed to save HR response.",
        });
        return;
      }
      onFeedback({ type: "success", text: data.message });
      setSelected(null);
      invalidateCache("/api/consultations");
      await loadConsultations(true);
      onUpdated();
    } finally {
      setSaving(false);
    }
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
                      <button
                        type="button"
                        onClick={() => openModal(item)}
                        className={`inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer ${
                          item.status === "open" || item.status === "in_review"
                            ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                            : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {item.status === "open" ? "Respond" : "Manage"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* HR Respond / Schedule Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-pink-50 text-pink-600 flex items-center justify-center">
                  <HeartHandshake className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    {selected.is_anonymous
                      ? "Anonymous Employee"
                      : `${selected.employee_name} (${selected.employee_code})`}
                  </h4>
                  <p className="text-xs text-slate-500">
                    {selected.is_anonymous
                      ? "Confidential — Identity Hidden"
                      : `${selected.position} • ${selected.department}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveResponse}
              className="p-6 overflow-y-auto space-y-4 text-sm"
            >
              <div className="flex flex-wrap items-center gap-2">
                <ConsultationModeBadge mode={selected.mode} />
                <ConsultationStatusBadge status={selected.status} />
                {selected.is_anonymous && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[11px] font-bold">
                    <Shield className="w-3 h-3" />
                    Anonymous Mode
                  </span>
                )}
              </div>

              <div>
                <p className="text-xs font-bold text-slate-500 uppercase mb-1">
                  {selected.subject}
                </p>
                <p className="text-sm text-slate-800 bg-slate-50 p-3.5 rounded-xl border border-slate-200/70 whitespace-pre-wrap leading-relaxed">
                  {selected.message}
                </p>
              </div>

              {selected.entry_type === "appointment" && (
                <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-3.5 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-indigo-900 inline-flex items-center gap-1.5">
                      <CalendarClock className="w-4 h-4" />
                      Appointment Schedule
                    </span>
                    {selected.meeting_channel && (
                      <span className="text-[11px] font-semibold text-indigo-700">
                        {MEETING_CHANNEL_LABELS[selected.meeting_channel]}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Confirmed Date
                      </label>
                      <input
                        type="date"
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Confirmed Time (WITA)
                      </label>
                      <input
                        type="time"
                        value={scheduledTime}
                        onChange={(e) => setScheduledTime(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Meeting Room or Video Call Link
                    </label>
                    <input
                      type="text"
                      value={meetingRoom}
                      onChange={(e) => setMeetingRoom(e.target.value)}
                      placeholder="e.g. HR Private Room 2F or https://meet.google.com/..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Status
                </label>
                <select
                  value={formStatus}
                  onChange={(e) =>
                    setFormStatus(e.target.value as ConsultationStatus)
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="open">Open</option>
                  <option value="in_review">In Review</option>
                  <option value="scheduled">Scheduled (Appointment Confirmed)</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Private HR Response
                </label>
                <textarea
                  rows={3}
                  value={hrResponse}
                  onChange={(e) => setHrResponse(e.target.value)}
                  placeholder="Write a supportive response or follow-up note for the employee..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {saving ? "Saving..." : "Save Response"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
