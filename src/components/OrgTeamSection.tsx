"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileText,
  GitFork,
  MapPin,
  Users,
  X,
  XCircle,
} from "lucide-react";
import type {
  AttendanceRecord,
  HrRequestRecord,
  OrgMember,
  UserProfile,
} from "@/lib/types";
import { WORK_MODE_LABELS } from "@/lib/types";
import {
  formatDateID,
  formatTimeWIB,
  getJakartaDateString,
} from "@/lib/time";
import {
  fetchWithCache,
  getCached,
  invalidateCache,
  prefetchUrl,
} from "@/lib/clientCache";
import {
  ApprovalStepper,
  AttendanceApprovalBadge,
  AttendanceStatusBadge,
  RequestStatusBadge,
  RequestTypeBadge,
} from "./StatusBadge";

interface OrgTeamSectionProps {
  user: UserProfile;
  directReportsCount: number;
  initialSubTab?: "org" | "requests" | "attendance";
  onUpdated: () => void;
}

interface TreeNode extends OrgMember {
  children: TreeNode[];
}

function buildOrgTree(members: OrgMember[]): TreeNode[] {
  const map = new Map<number, TreeNode>();
  for (const m of members) {
    map.set(m.id, { ...m, children: [] });
  }
  const roots: TreeNode[] = [];
  for (const node of map.values()) {
    if (node.manager_id && map.has(node.manager_id)) {
      map.get(node.manager_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export function OrgTeamSection({
  user,
  directReportsCount,
  initialSubTab = "org",
  onUpdated,
}: OrgTeamSectionProps) {
  const isManager = directReportsCount > 0;
  const [activeTab, setActiveTab] = useState<"org" | "requests" | "attendance">(
    initialSubTab
  );

  // Org state
  const initialOrgCached = getCached<{ members?: OrgMember[] }>("/api/org");
  const [members, setMembers] = useState<OrgMember[]>(
    () => initialOrgCached?.members || []
  );
  const [loadingOrg, setLoadingOrg] = useState(() => !initialOrgCached);
  const [updatingManagerId, setUpdatingManagerId] = useState<number | null>(
    null
  );

  // Team Requests state
  const initialTeamReqCached = getCached<{ requests?: HrRequestRecord[] }>(
    "/api/requests?scope=team"
  );
  const [teamRequests, setTeamRequests] = useState<HrRequestRecord[]>(
    () => initialTeamReqCached?.requests || []
  );
  const [loadingReq, setLoadingReq] = useState(() => !initialTeamReqCached);
  const [reviewReq, setReviewReq] = useState<HrRequestRecord | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [processingReq, setProcessingReq] = useState(false);

  // Team Attendance state
  const [month, setMonth] = useState(() => getJakartaDateString().slice(0, 7));
  const initialTeamAttUrl = `/api/attendance?scope=team&month=${encodeURIComponent(month)}`;
  const initialTeamAttCached = getCached<{ records?: AttendanceRecord[] }>(
    initialTeamAttUrl
  );
  const [teamAttendance, setTeamAttendance] = useState<AttendanceRecord[]>(
    () => initialTeamAttCached?.records || []
  );
  const [loadingAtt, setLoadingAtt] = useState(() => !initialTeamAttCached);
  const [reviewAtt, setReviewAtt] = useState<AttendanceRecord | null>(null);
  const [attNote, setAttNote] = useState("");
  const [processingAtt, setProcessingAtt] = useState(false);
  const [loadingMedia, setLoadingMedia] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    setActiveTab(initialSubTab);
  }, [initialSubTab]);

  const loadOrg = useCallback(async (force = false) => {
    const url = "/api/org";
    const cached = !force ? getCached<{ members?: OrgMember[] }>(url) : null;
    if (cached?.members) {
      setMembers(cached.members);
      setLoadingOrg(false);
    } else if (!force) {
      setLoadingOrg(true);
    }
    try {
      const data = await fetchWithCache<{ members?: OrgMember[] }>(url, {
        force,
      });
      if (data?.members) {
        setMembers(data.members);
      }
    } finally {
      setLoadingOrg(false);
    }
  }, []);

  const loadTeamRequests = useCallback(async (force = false) => {
    const url = "/api/requests?scope=team";
    const cached = !force
      ? getCached<{ requests?: HrRequestRecord[] }>(url)
      : null;
    if (cached?.requests) {
      setTeamRequests(cached.requests);
      setLoadingReq(false);
    } else if (!force) {
      setLoadingReq(true);
    }
    try {
      const data = await fetchWithCache<{ requests?: HrRequestRecord[] }>(url, {
        force,
      });
      if (data?.requests) {
        setTeamRequests(data.requests);
      }
    } finally {
      setLoadingReq(false);
    }
  }, []);

  const loadTeamAttendance = useCallback(
    async (selectedMonth: string, force = false) => {
      const url = `/api/attendance?scope=team&month=${encodeURIComponent(selectedMonth)}`;
      const cached = !force
        ? getCached<{ records?: AttendanceRecord[] }>(url)
        : null;
      if (cached?.records) {
        setTeamAttendance(cached.records);
        setLoadingAtt(false);
      } else if (!force) {
        setLoadingAtt(true);
      }
      try {
        const data = await fetchWithCache<{ records?: AttendanceRecord[] }>(
          url,
          { force }
        );
        if (data?.records) {
          setTeamAttendance(data.records);
        }
      } finally {
        setLoadingAtt(false);
      }
    },
    []
  );

  async function openRequestModal(req: HrRequestRecord) {
    setReviewReq(req);
    setReviewNote(req.manager_note || "");
    if (!req.has_attachment || req.attachment_data) return;
    setLoadingMedia(true);
    try {
      const res = await fetch(`/api/requests/${req.id}`);
      if (res.ok) {
        const data = await res.json();
        setReviewReq((prev) =>
          prev && prev.id === req.id
            ? { ...prev, attachment_data: data.attachment_data ?? null }
            : prev
        );
      }
    } finally {
      setLoadingMedia(false);
    }
  }

  async function openAttendanceModal(rec: AttendanceRecord) {
    setReviewAtt(rec);
    setAttNote(rec.manager_approval_note || "");
    const needsPhotos =
      (rec.has_clock_in_photo && !rec.clock_in_photo) ||
      (rec.has_clock_out_photo && !rec.clock_out_photo);
    if (!needsPhotos) return;
    setLoadingMedia(true);
    try {
      const res = await fetch(`/api/attendance/${rec.id}`);
      if (res.ok) {
        const data = await res.json();
        setReviewAtt((prev) =>
          prev && prev.id === rec.id
            ? {
                ...prev,
                clock_in_photo: data.clock_in_photo ?? prev.clock_in_photo,
                clock_out_photo: data.clock_out_photo ?? prev.clock_out_photo,
              }
            : prev
        );
      }
    } finally {
      setLoadingMedia(false);
    }
  }

  useEffect(() => {
    if (activeTab === "org") loadOrg();
    if (activeTab === "requests") loadTeamRequests();
    if (activeTab === "attendance") loadTeamAttendance(month);
  }, [activeTab, month, loadOrg, loadTeamRequests, loadTeamAttendance]);

  const treeRoots = useMemo(() => buildOrgTree(members), [members]);

  async function handleChangeManager(employeeId: number, managerVal: string) {
    setUpdatingManagerId(employeeId);
    setFeedback(null);
    try {
      const res = await fetch("/api/org", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employee_id: employeeId,
          manager_id: managerVal ? Number(managerVal) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Failed to update reporting line.",
        });
        return;
      }
      setFeedback({ type: "success", text: data.message });
      invalidateCache("/api/org");
      invalidateCache("/api/employees");
      await loadOrg(true);
      onUpdated();
    } finally {
      setUpdatingManagerId(null);
    }
  }

  async function handleReviewRequest(action: "approve" | "reject") {
    if (!reviewReq) return;
    setProcessingReq(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/requests/${reviewReq.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, review_note: reviewNote }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Failed to review request.",
        });
        return;
      }
      setFeedback({ type: "success", text: data.message });
      setReviewReq(null);
      setReviewNote("");
      invalidateCache("/api/requests");
      await loadTeamRequests(true);
      onUpdated();
    } finally {
      setProcessingReq(false);
    }
  }

  async function handleReviewAttendance(
    attId: number,
    action: "approve" | "reject",
    noteText?: string
  ) {
    setProcessingAtt(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/attendance/${attId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          approval_note: noteText ?? attNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Failed to review attendance.",
        });
        return;
      }
      setFeedback({ type: "success", text: data.message });
      setReviewAtt(null);
      setAttNote("");
      invalidateCache("/api/attendance");
      await loadTeamAttendance(month, true);
      onUpdated();
    } finally {
      setProcessingAtt(false);
    }
  }

  function renderTreeNode(node: TreeNode, depth = 0) {
    const initials = node.name
      .split(" ")
      .slice(0, 2)
      .map((s) => s[0])
      .join("")
      .toUpperCase();
    const isMe = node.id === user.id;

    return (
      <div key={node.id} className={depth > 0 ? "ml-5 sm:ml-8 pl-4 border-l-2 border-slate-200 mt-2.5" : "mt-3 first:mt-0"}>
        <div
          className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
            isMe
              ? "bg-indigo-50/60 border-indigo-300"
              : "bg-white border-slate-200/90 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl font-bold text-xs flex items-center justify-center shrink-0 ${
                depth === 0
                  ? "bg-slate-900 text-white"
                  : node.children.length > 0
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-700"
              }`}
            >
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                  {node.name}
                </p>
                {isMe && (
                  <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold">
                    You
                  </span>
                )}
                {node.role === "hrd" && (
                  <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[10px] font-bold">
                    HR Admin
                  </span>
                )}
                {node.children.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                    {node.children.length} direct report
                    {node.children.length > 1 ? "s" : ""}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 truncate mt-0.5">
                {node.position} • {node.department} ({node.employee_code})
              </p>
            </div>
          </div>

          {user.role === "hrd" && (
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-semibold text-slate-400">
                Reports to:
              </span>
              <select
                disabled={updatingManagerId === node.id}
                value={node.manager_id ?? ""}
                onChange={(e) => handleChangeManager(node.id, e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Top Level (No Manager)</option>
                {members
                  .filter((m) => m.id !== node.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.position})
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>

        {node.children.length > 0 && (
          <div>{node.children.map((child) => renderTreeNode(child, depth + 1))}</div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Compact Sub-Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-1.5 flex items-center gap-1.5 overflow-x-auto">
        <button
          type="button"
          onClick={() => {
            setActiveTab("org");
            setFeedback(null);
          }}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer ${
            activeTab === "org"
              ? "bg-indigo-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <GitFork className="w-4 h-4 shrink-0" />
          Org Chart
        </button>

        {isManager && (
          <>
            <button
              type="button"
              onMouseEnter={() => prefetchUrl("/api/requests?scope=team")}
              onClick={() => {
                setActiveTab("requests");
                setFeedback(null);
              }}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer ${
                activeTab === "requests"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <ClipboardCheck className="w-4 h-4 shrink-0" />
              Team Requests
            </button>
            <button
              type="button"
              onMouseEnter={() =>
                prefetchUrl(
                  `/api/attendance?scope=team&month=${encodeURIComponent(month)}`
                )
              }
              onClick={() => {
                setActiveTab("attendance");
                setFeedback(null);
              }}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer ${
                activeTab === "attendance"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <MapPin className="w-4 h-4 shrink-0" />
              Team Attendance
            </button>
          </>
        )}
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-sm flex items-start gap-2.5 border ${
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

      {/* TAB 1: ORG CHART */}
      {activeTab === "org" && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Organization Structure
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                2-Stage Approval Policy: Requests &amp; attendance route to the
                employee&apos;s Direct Manager (Step 1) first, then HR Admin
                (Step 2).
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-xl">
              <Users className="w-3.5 h-3.5 text-indigo-600" />
              {members.length} active members
            </div>
          </div>

          {loadingOrg ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Loading organization tree...
            </div>
          ) : treeRoots.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No active employees found.
            </div>
          ) : (
            <div>{treeRoots.map((root) => renderTreeNode(root, 0))}</div>
          )}
        </div>
      )}

      {/* TAB 2: TEAM LEAVE / OVERTIME / CORRECTION REQUESTS */}
      {activeTab === "requests" && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900">
              Direct Reports — Leave &amp; Requests (Step 1)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Review your team&apos;s requests first. Approved items forward
              automatically to HR Admin for Step 2 final approval.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                  <th className="py-3 px-5">Employee</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Date / Time</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loadingReq ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      Loading team requests...
                    </td>
                  </tr>
                ) : teamRequests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      No requests from your direct reports yet.
                    </td>
                  </tr>
                ) : (
                  teamRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-5">
                        <p className="font-bold text-slate-900 text-xs">
                          {req.employee_name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {req.employee_code} • {req.position}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <RequestTypeBadge type={req.request_type} />
                        {req.sub_category && (
                          <p className="text-[11px] text-slate-500 mt-1">
                            {req.sub_category}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                        <p className="font-semibold text-slate-900">
                          {formatDateID(req.start_date)}
                          {req.end_date !== req.start_date
                            ? ` – ${formatDateID(req.end_date)}`
                            : ""}
                        </p>
                        <p className="text-slate-500 mt-0.5">
                          {req.request_type === "lembur"
                            ? `${req.requested_time} – ${req.end_time} WITA (${req.duration_hours ?? 0} hrs)`
                            : req.request_type === "koreksi_absensi"
                              ? `${req.requested_time ? `In ${req.requested_time}` : ""}${req.requested_time && req.end_time ? " • " : ""}${req.end_time ? `Out ${req.end_time}` : ""} WITA`
                              : req.requested_time
                                ? `At ${req.requested_time} WITA`
                                : `${req.total_days} day(s)`}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <p className="text-xs text-slate-700 line-clamp-2">
                          {req.reason}
                        </p>
                        {req.attachment_name && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 mt-1">
                            <FileText className="w-3 h-3" />
                            Has attachment
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <RequestStatusBadge status={req.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openRequestModal(req)}
                          className={`inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer ${
                            req.status === "pending_manager" ||
                            req.status === "pending"
                              ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                              : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {req.status === "pending_manager" ||
                          req.status === "pending"
                            ? "Review (Step 1)"
                            : "Details"}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: TEAM ATTENDANCE APPROVAL */}
      {activeTab === "attendance" && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Direct Reports — Attendance Verification (Step 1)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Inspect your team&apos;s selfie proof &amp; GPS location. Once
                approved by you, HR Admin will finalize Step 2.
              </p>
            </div>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                  <th className="py-3 px-5">Date</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-3">Clock In</th>
                  <th className="py-3 px-3">Clock Out</th>
                  <th className="py-3 px-3">Approval</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loadingAtt ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      Loading team attendance...
                    </td>
                  </tr>
                ) : teamAttendance.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      No attendance records from your team for this month.
                    </td>
                  </tr>
                ) : (
                  teamAttendance.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-5 whitespace-nowrap text-xs font-semibold text-slate-900">
                        {formatDateID(rec.work_date)}
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-600">
                          {WORK_MODE_LABELS[rec.work_mode] || rec.work_mode}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900 text-xs">
                          {rec.employee_name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {rec.employee_code} • {rec.position}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <p className="font-mono text-xs font-semibold text-slate-800">
                          {formatTimeWIB(rec.clock_in_at)}
                        </p>
                        <div className="mt-1">
                          <AttendanceStatusBadge
                            status={rec.clock_in_status}
                            type="in"
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <p className="font-mono text-xs font-semibold text-slate-800">
                          {formatTimeWIB(rec.clock_out_at)}
                        </p>
                        <div className="mt-1">
                          <AttendanceStatusBadge
                            status={rec.clock_out_status}
                            type="out"
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <AttendanceApprovalBadge status={rec.approval_status} />
                        {rec.manager_approver_name && (
                          <p className="text-[10px] text-slate-500 mt-0.5">
                            1. Mgr: {rec.manager_approver_name}
                          </p>
                        )}
                        {rec.approver_name && (
                          <p className="text-[10px] text-slate-400">
                            2. HR: {rec.approver_name}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openAttendanceModal(rec)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 rounded-lg cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Inspect
                          </button>
                          {(rec.approval_status === "pending_manager" ||
                            rec.approval_status === "pending") && (
                            <>
                              <button
                                type="button"
                                disabled={processingAtt}
                                title="Approve Step 1 (Forward to HR)"
                                onClick={() =>
                                  handleReviewAttendance(rec.id, "approve", "")
                                }
                                className="p-1.5 rounded-lg text-emerald-700 bg-emerald-50 hover:bg-emerald-100 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={processingAtt}
                                title="Reject Attendance"
                                onClick={() => {
                                  setReviewAtt(rec);
                                  setAttNote("");
                                }}
                                className="p-1.5 rounded-lg text-rose-700 bg-rose-50 hover:bg-rose-100 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            </>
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
      )}

      {/* REQUEST REVIEW MODAL */}
      {reviewReq && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-slate-900">
                  Manager Request Review
                </h4>
                <p className="text-xs text-slate-500">
                  {reviewReq.employee_name} ({reviewReq.employee_code})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewReq(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <RequestTypeBadge type={reviewReq.request_type} />
                <RequestStatusBadge status={reviewReq.status} />
                {reviewReq.sub_category && (
                  <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full">
                    {reviewReq.sub_category}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200/70 text-xs">
                <div>
                  <p className="text-slate-500">Date</p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {formatDateID(reviewReq.start_date)}
                    {reviewReq.end_date !== reviewReq.start_date
                      ? ` – ${formatDateID(reviewReq.end_date)}`
                      : ""}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Details</p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {reviewReq.request_type === "lembur"
                      ? `${reviewReq.requested_time} – ${reviewReq.end_time} WITA (${reviewReq.duration_hours ?? 0} hrs)`
                      : reviewReq.request_type === "koreksi_absensi"
                        ? `${reviewReq.requested_time ? `In ${reviewReq.requested_time}` : ""}${reviewReq.requested_time && reviewReq.end_time ? " • " : ""}${reviewReq.end_time ? `Out ${reviewReq.end_time}` : ""} WITA`
                        : reviewReq.requested_time
                          ? `${reviewReq.requested_time} WITA`
                          : `${reviewReq.total_days} Day(s)`}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-bold text-slate-500 uppercase mb-1">
                  Reason
                </p>
                <p className="text-sm text-slate-800 bg-slate-50 p-3.5 rounded-xl border border-slate-200/70 whitespace-pre-wrap">
                  {reviewReq.reason}
                </p>
              </div>

              {reviewReq.attachment_data ? (
                <div>
                  <p className="text-xs font-bold text-slate-500 uppercase mb-1.5">
                    Attachment ({reviewReq.attachment_name})
                  </p>
                  {reviewReq.attachment_data.startsWith("data:image/") ? (
                    <img
                      src={reviewReq.attachment_data}
                      alt={reviewReq.attachment_name || "Attachment"}
                      className="w-full max-h-60 object-contain rounded-xl border border-slate-200 bg-slate-50"
                    />
                  ) : (
                    <a
                      href={reviewReq.attachment_data}
                      download={reviewReq.attachment_name || "attachment"}
                      className="inline-flex items-center gap-2 text-xs font-bold text-indigo-600 bg-indigo-50 px-3.5 py-2 rounded-xl hover:bg-indigo-100"
                    >
                      <Download className="w-4 h-4" />
                      Download {reviewReq.attachment_name}
                    </a>
                  )}
                </div>
              ) : reviewReq.has_attachment && loadingMedia ? (
                <p className="text-xs text-slate-400">Loading attachment...</p>
              ) : null}

              <ApprovalStepper
                status={reviewReq.status}
                managerStatus={reviewReq.manager_status}
                managerName={reviewReq.manager_name}
                managerReviewerName={reviewReq.manager_reviewer_name}
                managerNote={reviewReq.manager_note}
                hrReviewerName={reviewReq.reviewer_name}
                hrNote={reviewReq.review_note}
              />

              {reviewReq.status === "pending_hr" && (
                <div className="rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2.5 text-xs text-sky-800">
                  Step 1 approved by Manager. Now awaiting Step 2 final approval
                  from HR Admin.
                </div>
              )}

              {(reviewReq.status === "pending_manager" ||
                reviewReq.status === "pending") && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Manager Review Note (Step 1 — Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="Add an approval comment or rejection reason..."
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>

                  <div className="flex items-center gap-3 pt-2">
                    <button
                      type="button"
                      disabled={processingReq}
                      onClick={() => handleReviewRequest("reject")}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-sm border border-rose-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={processingReq}
                      onClick={() => handleReviewRequest("approve")}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      Approve Step 1 (Send to HR)
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ATTENDANCE VERIFICATION MODAL */}
      {reviewAtt && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-slate-900">
                    {reviewAtt.employee_name} — {formatDateID(reviewAtt.work_date)}
                  </h4>
                  <AttendanceApprovalBadge status={reviewAtt.approval_status} />
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {reviewAtt.employee_code} • {reviewAtt.position} • Mode{" "}
                  {WORK_MODE_LABELS[reviewAtt.work_mode] || reviewAtt.work_mode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewAtt(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-slate-500">
                      Clock In ({formatTimeWIB(reviewAtt.clock_in_at)})
                    </span>
                    <AttendanceStatusBadge
                      status={reviewAtt.clock_in_status}
                      type="in"
                    />
                  </div>
                  {reviewAtt.clock_in_photo ? (
                    <img
                      src={reviewAtt.clock_in_photo}
                      alt="Clock-In Photo"
                      className="w-full aspect-[4/3] object-cover rounded-xl border border-slate-200"
                    />
                  ) : (
                    <div className="w-full aspect-[4/3] rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                      {loadingMedia && reviewAtt.has_clock_in_photo
                        ? "Loading photo..."
                        : "No photo"}
                    </div>
                  )}
                  <p className="text-xs text-slate-600">
                    {reviewAtt.clock_in_address || "-"}
                  </p>
                  {reviewAtt.clock_in_lat !== null &&
                    reviewAtt.clock_in_lng !== null && (
                      <a
                        href={`https://www.google.com/maps?q=${reviewAtt.clock_in_lat},${reviewAtt.clock_in_lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        Open in Google Maps
                      </a>
                    )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-slate-500">
                      Clock Out ({formatTimeWIB(reviewAtt.clock_out_at)})
                    </span>
                    <AttendanceStatusBadge
                      status={reviewAtt.clock_out_status}
                      type="out"
                    />
                  </div>
                  {reviewAtt.clock_out_photo ? (
                    <img
                      src={reviewAtt.clock_out_photo}
                      alt="Clock-Out Photo"
                      className="w-full aspect-[4/3] object-cover rounded-xl border border-slate-200"
                    />
                  ) : (
                    <div className="w-full aspect-[4/3] rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                      {loadingMedia && reviewAtt.has_clock_out_photo
                        ? "Loading photo..."
                        : "Not clocked out yet"}
                    </div>
                  )}
                  <p className="text-xs text-slate-600">
                    {reviewAtt.clock_out_address || "-"}
                  </p>
                  {reviewAtt.clock_out_lat !== null &&
                    reviewAtt.clock_out_lng !== null && (
                      <a
                        href={`https://www.google.com/maps?q=${reviewAtt.clock_out_lat},${reviewAtt.clock_out_lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        Open in Google Maps
                      </a>
                    )}
                </div>
              </div>

              <ApprovalStepper
                status={reviewAtt.approval_status}
                managerStatus={reviewAtt.manager_approval_status}
                managerName={reviewAtt.manager_name}
                managerReviewerName={reviewAtt.manager_approver_name}
                managerNote={reviewAtt.manager_approval_note}
                hrReviewerName={reviewAtt.approver_name}
                hrNote={reviewAtt.approval_note}
              />

              {reviewAtt.approval_status === "pending_hr" && (
                <div className="rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2.5 text-xs text-sky-800">
                  Step 1 approved by Manager. Now awaiting Step 2 final
                  verification from HR Admin.
                </div>
              )}

              {(reviewAtt.approval_status === "pending_manager" ||
                reviewAtt.approval_status === "pending") && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Manager Verification Note (Step 1 — Optional)
                    </label>
                    <input
                      value={attNote}
                      onChange={(e) => setAttNote(e.target.value)}
                      placeholder="e.g. Verified location / outside office radius..."
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={processingAtt}
                      onClick={() =>
                        handleReviewAttendance(reviewAtt.id, "reject", attNote)
                      }
                      className="flex-1 py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-sm border border-rose-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      Reject Attendance
                    </button>
                    <button
                      type="button"
                      disabled={processingAtt}
                      onClick={() =>
                        handleReviewAttendance(reviewAtt.id, "approve", attNote)
                      }
                      className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      Approve Step 1 (Send to HR)
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
