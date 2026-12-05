"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  EyeOff,
  HeartHandshake,
  Lock,
  MapPin,
  MessageCircle,
  MessageSquareHeart,
  Send,
  Shield,
  User,
  Video,
  XCircle,
} from "lucide-react";
import type {
  ConsultationEntryType,
  ConsultationMode,
  HrConsultationRecord,
  MeetingChannel,
  UserProfile,
} from "@/lib/types";
import { MEETING_CHANNEL_LABELS } from "@/lib/types";
import { formatDateID, getJakartaDateString } from "@/lib/time";
import { fetchWithCache, getCached, invalidateCache } from "@/lib/clientCache";
import {
  ConsultationModeBadge,
  ConsultationStatusBadge,
} from "./StatusBadge";
import { HrCareChatModal } from "./HrCareChatModal";

interface HrCareSectionProps {
  user: UserProfile;
  onUpdated: () => void;
}

const MODE_OPTIONS: Array<{
  value: ConsultationMode;
  label: string;
  hint: string;
}> = [
  {
    value: "curhat",
    label: "Safe Talk / Counseling",
    hint: "Open sharing, stress, burnout, or personal support",
  },
  {
    value: "administrative",
    label: "Administrative & Policy",
    hint: "Payroll, contract, leave policy, benefits, or HR docs",
  },
  {
    value: "workplace_issue",
    label: "Workplace / Team Issue",
    hint: "Team friction, communication concern, or fairness report",
  },
  {
    value: "career",
    label: "Career & Development",
    hint: "Role growth, training, mentoring, or performance feedback",
  },
  {
    value: "other",
    label: "Other / General Feedback",
    hint: "Suggestions, ideas, or anything else for HR",
  },
];

export function HrCareSection({ user, onUpdated }: HrCareSectionProps) {
  const today = getJakartaDateString();
  const cacheUrl = "/api/consultations?scope=mine";
  const initialCached = getCached<{ consultations?: HrConsultationRecord[] }>(
    cacheUrl
  );

  const [entryType, setEntryType] =
    useState<ConsultationEntryType>("appointment");
  const [mode, setMode] = useState<ConsultationMode>("curhat");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [preferredDate, setPreferredDate] = useState(today);
  const [preferredTime, setPreferredTime] = useState("10:00");
  const [meetingChannel, setMeetingChannel] =
    useState<MeetingChannel>("in_person");

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [items, setItems] = useState<HrConsultationRecord[]>(
    () => initialCached?.consultations || []
  );
  const [loading, setLoading] = useState(() => !initialCached);
  const [filterType, setFilterType] = useState<"all" | ConsultationEntryType>(
    "all"
  );
  const [activeChat, setActiveChat] = useState<HrConsultationRecord | null>(
    null
  );

  const loadItems = useCallback(
    async (force = false) => {
      const cached = !force
        ? getCached<{ consultations?: HrConsultationRecord[] }>(cacheUrl)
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
        }>(cacheUrl, { force });
        if (data?.consultations) {
          setItems(data.consultations);
        }
      } finally {
        setLoading(false);
      }
    },
    [cacheUrl]
  );

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/consultations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entry_type: entryType,
          mode,
          is_anonymous: isAnonymous,
          subject,
          message,
          preferred_date: entryType === "appointment" ? preferredDate : null,
          preferred_time: entryType === "appointment" ? preferredTime : null,
          meeting_channel: entryType === "appointment" ? meetingChannel : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Failed to submit.",
        });
        return;
      }
      setFeedback({ type: "success", text: data.message });
      setSubject("");
      setMessage("");
      invalidateCache("/api/consultations");
      await loadItems(true);
      onUpdated();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while submitting to HR.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCloseItem(id: number) {
    const res = await fetch(`/api/consultations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "close" }),
    });
    if (res.ok) {
      invalidateCache("/api/consultations");
      await loadItems(true);
      onUpdated();
    }
  }

  const filteredItems =
    filterType === "all"
      ? items
      : items.filter((item) => item.entry_type === filterType);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Consultation & Feedback Form */}
        <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 sm:p-6">
          <div className="flex items-start gap-3.5 mb-5">
            <div className="w-11 h-11 rounded-2xl bg-pink-50 text-pink-600 flex items-center justify-center shrink-0">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                HR Care — Consultation &amp; Safe Talk
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Arrange a 1-on-1 consultation with HR or share online feedback
                openly — as yourself or anonymously.
              </p>
            </div>
          </div>

          {/* Primary Type Toggle */}
          <div className="grid grid-cols-2 gap-2.5 p-1.5 rounded-2xl bg-slate-100 mb-5">
            <button
              type="button"
              onClick={() => {
                setEntryType("appointment");
                setFeedback(null);
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                entryType === "appointment"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <CalendarClock className="w-4 h-4 shrink-0" />
              Book HR Appointment
            </button>
            <button
              type="button"
              onClick={() => {
                setEntryType("feedback");
                setFeedback(null);
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                entryType === "feedback"
                  ? "bg-white text-pink-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <MessageSquareHeart className="w-4 h-4 shrink-0" />
              Safe Talk &amp; Feedback
            </button>
          </div>

          {feedback && (
            <div
              className={`mb-5 rounded-xl px-4 py-3 text-sm flex items-start gap-2.5 border ${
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

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Identity Privacy Switch */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Identity Mode
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAnonymous(false)}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition cursor-pointer ${
                    !isAnonymous
                      ? "bg-indigo-50/70 border-indigo-400 ring-1 ring-indigo-400/30"
                      : "bg-white border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      !isAnonymous
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <User className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      As Myself ({user.name.split(" ")[0]})
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      HR sees your profile for direct personal follow-up
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setIsAnonymous(true)}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition cursor-pointer ${
                    isAnonymous
                      ? "bg-purple-50/80 border-purple-400 ring-1 ring-purple-400/30"
                      : "bg-white border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isAnonymous
                        ? "bg-purple-600 text-white"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <EyeOff className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">
                      Anonymous Mode
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Identity completely hidden from HR; read replies privately
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Topic Mode Selector */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Conversation Mode
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {MODE_OPTIONS.map((opt) => {
                  const active = mode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMode(opt.value)}
                      className={`px-3 py-2.5 rounded-xl border text-left transition cursor-pointer ${
                        active
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <p className="text-xs font-bold">{opt.label}</p>
                      <p
                        className={`text-[10px] mt-0.5 ${
                          active ? "text-slate-300" : "text-slate-500"
                        }`}
                      >
                        {opt.hint}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Appointment Date/Time/Channel */}
            {entryType === "appointment" && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-200/70">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Preferred Date
                  </label>
                  <input
                    type="date"
                    required
                    min={today}
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Preferred Time (WITA)
                  </label>
                  <input
                    type="time"
                    required
                    value={preferredTime}
                    onChange={(e) => setPreferredTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Session Channel
                  </label>
                  <select
                    value={meetingChannel}
                    onChange={(e) =>
                      setMeetingChannel(e.target.value as MeetingChannel)
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                  >
                    <option value="in_person">In-Person (HR Office)</option>
                    <option value="online_call">Online Video / Voice</option>
                    <option value="online_chat">Private Online Chat</option>
                  </select>
                </div>
              </div>
            )}

            {/* Subject */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Subject / Topic Title
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={160}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={
                  mode === "curhat"
                    ? "e.g. Feeling overwhelmed with current shift workload"
                    : mode === "administrative"
                      ? "e.g. Question about BPJS & annual leave policy"
                      : mode === "workplace_issue"
                        ? "e.g. Communication concern within department"
                        : "Brief summary of what you'd like to discuss..."
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Message */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                {entryType === "appointment"
                  ? "What would you like to discuss with HR?"
                  : "Your Message / Open Sharing"}
              </label>
              <textarea
                rows={4}
                required
                minLength={8}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={
                  isAnonymous
                    ? "Share openly and honestly. Your name, employee code, and department will NOT be visible to HR..."
                    : "Share your thoughts, questions, or details so HR can support you effectively..."
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className={`w-full py-3 px-4 rounded-xl text-white font-bold text-sm shadow-sm inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60 ${
                isAnonymous
                  ? "bg-purple-600 hover:bg-purple-700"
                  : "bg-indigo-600 hover:bg-indigo-700"
              }`}
            >
              <Send className="w-4 h-4" />
              {submitting
                ? "Sending to HR..."
                : entryType === "appointment"
                  ? isAnonymous
                    ? "Request Anonymous HR Consultation"
                    : "Request HR Consultation Appointment"
                  : isAnonymous
                    ? "Send Anonymous Feedback / Safe Talk"
                    : "Send Feedback / Safe Talk to HR"}
            </button>
          </form>
        </div>

        {/* Right: Confidentiality & Safe Space Guide */}
        <div className="xl:col-span-5 space-y-5">
          <div className="rounded-xl bg-[#132622] border border-[#223d37] p-6 text-[#f4f1ea]">
            <div className="flex items-center gap-3 pb-4 border-b border-white/10">
              <div className="w-9 h-9 rounded-lg bg-white/8 border border-white/12 flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4 text-[#c7a76c]" />
              </div>
              <div>
                <h3 className="font-display text-lg font-medium text-[#faf8f3] leading-tight">
                  Confidential Safe Space
                </h3>
                <p className="text-[11px] text-[#a7bcb6] mt-0.5">
                  Direct two-way HR channel with strict anonymity option
                </p>
              </div>
            </div>
            <ul className="space-y-3 text-xs text-[#c8d8d3] leading-relaxed mt-4">
              <li className="flex items-start gap-2.5">
                <Lock className="w-3.5 h-3.5 text-[#c7a76c] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#faf8f3]">True Anonymous Mode:</strong>{" "}
                  When enabled, HR cannot see your name, employee ID, or
                  department anywhere in the thread.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <MessageSquareHeart className="w-3.5 h-3.5 text-[#c7a76c] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#faf8f3]">Continuous Replies:</strong>{" "}
                  Exchange messages back and forth with HR without limits until
                  either side clicks <strong>Close Chat</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CalendarClock className="w-3.5 h-3.5 text-[#c7a76c] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#faf8f3]">Flexible 1-on-1 Sessions:</strong>{" "}
                  Request an in-person meeting at the HR office, online call, or
                  private written thread.
                </span>
              </li>
            </ul>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-3">
              When to Use Each Mode
            </h3>
            <div className="space-y-2.5 text-xs text-slate-600">
              {MODE_OPTIONS.map((m) => (
                <div
                  key={m.value}
                  className="flex items-start gap-2.5 pb-2 border-b border-slate-100 last:border-0 last:pb-0"
                >
                  <ConsultationModeBadge mode={m.value} />
                  <span className="text-[11px] leading-relaxed">{m.hint}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* My History List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              My HR Consultations &amp; Feedback
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Only visible to you. Track confirmed appointments and private HR
              replies here.
            </p>
          </div>
          <select
            value={filterType}
            onChange={(e) =>
              setFilterType(e.target.value as "all" | ConsultationEntryType)
            }
            className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 bg-white"
          >
            <option value="all">All Entries</option>
            <option value="appointment">HR Appointments</option>
            <option value="feedback">Safe Talk &amp; Feedback</option>
          </select>
        </div>

        <div className="divide-y divide-slate-100">
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-400">
              Loading your HR Care history...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              No consultations or feedback submitted yet.
            </div>
          ) : (
            filteredItems.map((item) => (
              <div key={item.id} className="p-5 space-y-3 hover:bg-slate-50/50">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          item.entry_type === "appointment"
                            ? "bg-indigo-50 text-indigo-700"
                            : "bg-pink-50 text-pink-700"
                        }`}
                      >
                        {item.entry_type === "appointment"
                          ? "HR Appointment"
                          : "Safe Talk / Feedback"}
                      </span>
                      <ConsultationModeBadge mode={item.mode} />
                      <ConsultationStatusBadge status={item.status} />
                      {item.is_anonymous && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">
                          <EyeOff className="w-3 h-3" />
                          Sent Anonymously
                        </span>
                      )}
                    </div>
                    <h4 className="font-bold text-slate-900 text-sm">
                      {item.subject}
                    </h4>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-400">
                      {formatDateID(item.created_at)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveChat(item)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 rounded-lg cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      {item.status === "closed"
                        ? `View Chat (${item.message_count ?? 1})`
                        : `Open Chat (${item.message_count ?? 1})`}
                    </button>
                    {item.status !== "closed" && (
                      <button
                        type="button"
                        onClick={() => handleCloseItem(item.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 px-2.5 py-1.5 rounded-lg cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Close Chat
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 rounded-xl p-3 border border-slate-200/70">
                  {item.message}
                </p>

                {item.entry_type === "appointment" && (
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5 text-indigo-500" />
                      Requested:{" "}
                      <strong>
                        {item.preferred_date
                          ? formatDateID(item.preferred_date)
                          : "-"}{" "}
                        {item.preferred_time ? `at ${item.preferred_time} WITA` : ""}
                      </strong>
                    </span>
                    {item.meeting_channel && (
                      <span className="inline-flex items-center gap-1">
                        <Video className="w-3.5 h-3.5 text-slate-400" />
                        {MEETING_CHANNEL_LABELS[item.meeting_channel]}
                      </span>
                    )}
                  </div>
                )}

                {/* Confirmed Schedule or HR Response */}
                {(item.scheduled_date ||
                  item.meeting_link_or_room ||
                  item.hr_response) && (
                  <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5 space-y-1.5 text-xs">
                    <p className="font-bold text-emerald-900">
                      HR Care Response
                      {item.handler_name ? ` — ${item.handler_name}` : ""}
                    </p>
                    {(item.scheduled_date || item.scheduled_time) && (
                      <p className="text-emerald-800">
                        Confirmed Schedule:{" "}
                        <strong>
                          {item.scheduled_date
                            ? formatDateID(item.scheduled_date)
                            : ""}{" "}
                          {item.scheduled_time
                            ? `at ${item.scheduled_time} WITA`
                            : ""}
                        </strong>
                      </p>
                    )}
                    {item.meeting_link_or_room && (
                      <p className="text-emerald-800 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Room / Link:{" "}
                          <strong>{item.meeting_link_or_room}</strong>
                        </span>
                      </p>
                    )}
                    {item.hr_response && (
                      <p className="text-emerald-950 whitespace-pre-wrap leading-relaxed pt-1">
                        {item.hr_response}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {activeChat && (
        <HrCareChatModal
          consultation={activeChat}
          viewerRole="employee"
          onCloseModal={() => setActiveChat(null)}
          onChanged={() => {
            invalidateCache("/api/consultations");
            void loadItems(true);
            onUpdated();
          }}
        />
      )}
    </div>
  );
}
