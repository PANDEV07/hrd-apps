"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CalendarClock,
  Check,
  EyeOff,
  Lock,
  MessageCircle,
  RefreshCw,
  Send,
  Shield,
  X,
  XCircle,
} from "lucide-react";
import type {
  ConsultationMessageRecord,
  ConsultationStatus,
  HrConsultationRecord,
} from "@/lib/types";
import { MEETING_CHANNEL_LABELS } from "@/lib/types";
import { formatDateID, formatTimeWIB } from "@/lib/time";
import {
  ConsultationModeBadge,
  ConsultationStatusBadge,
} from "./StatusBadge";

interface HrCareChatModalProps {
  consultation: HrConsultationRecord;
  viewerRole: "employee" | "hrd";
  onCloseModal: () => void;
  onChanged: () => void;
}

export function HrCareChatModal({
  consultation,
  viewerRole,
  onCloseModal,
  onChanged,
}: HrCareChatModalProps) {
  const [messages, setMessages] = useState<ConsultationMessageRecord[]>([]);
  const [chatStatus, setChatStatus] = useState<ConsultationStatus>(
    consultation.status
  );
  const [loading, setLoading] = useState(true);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // HR appointment schedule panel state
  const [showSchedule, setShowSchedule] = useState(
    viewerRole === "hrd" &&
      consultation.entry_type === "appointment" &&
      consultation.status === "open"
  );
  const [scheduledDate, setScheduledDate] = useState(
    consultation.scheduled_date || consultation.preferred_date || ""
  );
  const [scheduledTime, setScheduledTime] = useState(
    consultation.scheduled_time || consultation.preferred_time || ""
  );
  const [meetingRoom, setMeetingRoom] = useState(
    consultation.meeting_link_or_room || ""
  );
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleSaved, setScheduleSaved] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadMessages = useCallback(async () => {
    try {
      const res = await fetch(`/api/consultations/${consultation.id}/messages`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages || []);
        if (data.status) setChatStatus(data.status);
      }
    } finally {
      setLoading(false);
    }
  }, [consultation.id]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function handleSend(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || sending || chatStatus === "closed") return;

    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/consultations/${consultation.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to send reply.");
        return;
      }
      setReplyText("");
      await loadMessages();
      onChanged();
    } catch {
      setError("Network error while sending message.");
    } finally {
      setSending(false);
    }
  }

  async function handleCloseChat() {
    if (closing || chatStatus === "closed") return;
    setClosing(true);
    setError(null);
    try {
      const res = await fetch(`/api/consultations/${consultation.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "close" }),
      });
      if (res.ok) {
        setChatStatus("closed");
        onChanged();
      } else {
        const data = await res.json();
        setError(data.error || "Failed to close chat.");
      }
    } finally {
      setClosing(false);
    }
  }

  async function handleSaveSchedule(e: React.FormEvent) {
    e.preventDefault();
    setSavingSchedule(true);
    setScheduleSaved(false);
    setError(null);
    try {
      const res = await fetch(`/api/consultations/${consultation.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "scheduled",
          scheduled_date: scheduledDate || null,
          scheduled_time: scheduledTime || null,
          meeting_link_or_room: meetingRoom || null,
          hr_response: consultation.hr_response || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to confirm schedule.");
        return;
      }
      setChatStatus("scheduled");
      setScheduleSaved(true);
      onChanged();
    } finally {
      setSavingSchedule(false);
    }
  }

  const isClosed = chatStatus === "closed";

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-200 h-[85vh] max-h-[720px] flex flex-col">
        {/* Chat Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-start justify-between gap-3 bg-slate-50/70">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              <MessageCircle className="w-4 h-4 text-indigo-600 shrink-0" />
              <h4 className="font-extrabold text-slate-900 text-sm truncate">
                {consultation.subject}
              </h4>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <ConsultationModeBadge mode={consultation.mode} />
              <ConsultationStatusBadge status={chatStatus} />
              {consultation.is_anonymous && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">
                  <EyeOff className="w-3 h-3" />
                  Anonymous
                </span>
              )}
              {viewerRole === "hrd" && !consultation.is_anonymous && (
                <span className="text-[11px] font-semibold text-slate-500">
                  • {consultation.employee_name} ({consultation.department})
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              title="Refresh messages"
              onClick={loadMessages}
              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            {!isClosed && (
              <button
                type="button"
                disabled={closing}
                onClick={handleCloseChat}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                {closing ? "Closing..." : "Close Chat"}
              </button>
            )}
            <button
              type="button"
              onClick={onCloseModal}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Appointment Info / HR Scheduling Strip */}
        {consultation.entry_type === "appointment" && (
          <div className="px-5 py-2.5 border-b border-slate-100 bg-indigo-50/50 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-indigo-900">
                <CalendarClock className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>
                  {scheduledDate
                    ? `${chatStatus === "scheduled" ? "Confirmed" : "Requested"}: ${formatDateID(scheduledDate)} ${scheduledTime ? `at ${scheduledTime} WITA` : ""}`
                    : "Appointment requested"}
                </span>
                {consultation.meeting_channel && (
                  <span className="text-indigo-700 font-semibold">
                    • {MEETING_CHANNEL_LABELS[consultation.meeting_channel]}
                  </span>
                )}
                {meetingRoom && (
                  <span className="font-bold text-indigo-800">
                    • {meetingRoom}
                  </span>
                )}
              </div>
              {viewerRole === "hrd" && !isClosed && (
                <button
                  type="button"
                  onClick={() => setShowSchedule((v) => !v)}
                  className="text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer"
                >
                  {showSchedule ? "Hide Schedule" : "Set / Edit Schedule"}
                </button>
              )}
            </div>

            {viewerRole === "hrd" && showSchedule && !isClosed && (
              <form
                onSubmit={handleSaveSchedule}
                className="mt-2.5 pt-2.5 border-t border-indigo-200/70 grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                />
                <input
                  type="time"
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                />
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder="Room / Meet link"
                    value={meetingRoom}
                    onChange={(e) => setMeetingRoom(e.target.value)}
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                  <button
                    type="submit"
                    disabled={savingSchedule}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Save
                  </button>
                </div>
                {scheduleSaved && (
                  <p className="sm:col-span-3 text-[11px] font-semibold text-emerald-700">
                    Schedule confirmed &amp; employee notified!
                  </p>
                )}
              </form>
            )}
          </div>
        )}

        {/* Messages Scroll Area */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-slate-50/40">
          {consultation.is_anonymous && (
            <div className="mx-auto max-w-md rounded-xl bg-purple-50 border border-purple-200 px-3.5 py-2 text-[11px] text-purple-800 flex items-center justify-center gap-2 text-center">
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span>
                {viewerRole === "hrd"
                  ? "Anonymous Safe Talk — Sender identity is strictly hidden."
                  : "Anonymous Mode active — Your identity remains hidden on every reply."}
              </span>
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Loading conversation...
            </div>
          ) : messages.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No messages yet.
            </div>
          ) : (
            messages.map((msg) => {
              const isMine =
                (viewerRole === "employee" && msg.sender_role === "employee") ||
                (viewerRole === "hrd" && msg.sender_role === "hrd");
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    isMine ? "items-end" : "items-start"
                  }`}
                >
                  <span className="text-[10px] font-semibold text-slate-400 mb-1 px-1">
                    {msg.sender_name} • {formatDateID(msg.created_at)}{" "}
                    {formatTimeWIB(msg.created_at)}
                  </span>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs sm:text-sm whitespace-pre-wrap leading-relaxed shadow-xs ${
                      isMine
                        ? "bg-indigo-600 text-white rounded-br-md"
                        : "bg-white text-slate-800 border border-slate-200 rounded-bl-md"
                    }`}
                  >
                    {msg.message}
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Error strip */}
        {error && (
          <div className="px-5 py-2 bg-rose-50 border-t border-rose-200 text-xs text-rose-700 font-semibold">
            {error}
          </div>
        )}

        {/* Bottom Reply Box OR Closed Banner */}
        {isClosed ? (
          <div className="px-5 py-4 border-t border-slate-200 bg-slate-100 flex items-center justify-center gap-2 text-xs font-bold text-slate-600">
            <Lock className="w-4 h-4 text-slate-500" />
            This conversation has been closed. Replies are disabled.
          </div>
        ) : (
          <form
            onSubmit={handleSend}
            className="p-3.5 border-t border-slate-200 bg-white flex items-end gap-2.5"
          >
            <textarea
              rows={2}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={
                viewerRole === "hrd"
                  ? "Type your reply to the employee... (Enter to send)"
                  : "Type your message to HR... (Enter to send)"
              }
              className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
            />
            <button
              type="submit"
              disabled={sending || !replyText.trim()}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 h-[44px]"
            >
              <Send className="w-4 h-4" />
              {sending ? "..." : "Send"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
