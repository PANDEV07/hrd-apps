"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  AlertOctagon,
  AlertTriangle,
  Banknote,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileText,
  HeartHandshake,
  Info,
  KeyRound,
  LocateFixed,
  MapPin,
  Megaphone,
  Pencil,
  Pin,
  Plus,
  Power,
  Settings,
  Trash2,
  Users,
  X,
  XCircle,
} from "lucide-react";
import type {
  AnnouncementCategory,
  AnnouncementPriority,
  AnnouncementRecord,
  AttendanceRecord,
  CompanySettings,
  HrRequestRecord,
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
  AnnouncementCategoryBadge,
  AnnouncementPriorityBadge,
  ApprovalStepper,
  AttendanceApprovalBadge,
  AttendanceStatusBadge,
  RequestStatusBadge,
  RequestTypeBadge,
} from "./StatusBadge";
import { HrdPayrollTab } from "./HrdPayrollTab";
import { HrdConsultationsTab } from "./HrdConsultationsTab";
import { HrdDocumentsTab } from "./HrdDocumentsTab";

export type HrdSubTab =
  | "approvals"
  | "attendance"
  | "payroll"
  | "consultations"
  | "documents"
  | "employees"
  | "announcements";

interface HrdAdminSectionProps {
  currentUserId: number;
  currentUserPosition?: string;
  settings: CompanySettings | null;
  initialSubTab?: HrdSubTab;
  onUpdated: () => void;
}

export function HrdAdminSection({
  currentUserId,
  currentUserPosition,
  settings,
  initialSubTab = "approvals",
  onUpdated,
}: HrdAdminSectionProps) {
  const isHrdManager = String(currentUserPosition || "")
    .toLowerCase()
    .includes("manager");
  const [activeTab, setActiveTab] = useState<HrdSubTab>(initialSubTab);

  useEffect(() => {
    setActiveTab(initialSubTab);
  }, [initialSubTab]);

  // Approvals state
  const initialReqUrl = "/api/requests?scope=all&type=all&status=all";
  const initialReqCached = getCached<{ requests?: HrRequestRecord[] }>(
    initialReqUrl
  );
  const [requests, setRequests] = useState<HrRequestRecord[]>(
    () => initialReqCached?.requests || []
  );
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loadingReq, setLoadingReq] = useState(() => !initialReqCached);
  const [reviewTarget, setReviewTarget] = useState<HrRequestRecord | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [processingId, setProcessingId] = useState<number | null>(null);

  // Attendance recap state
  const [month, setMonth] = useState(() => getJakartaDateString().slice(0, 7));
  const initialAttCached = getCached<{ records?: AttendanceRecord[] }>(
    `/api/attendance?scope=all&month=${encodeURIComponent(month)}`
  );
  const [attendanceList, setAttendanceList] = useState<AttendanceRecord[]>(
    () => initialAttCached?.records || []
  );
  const [loadingAtt, setLoadingAtt] = useState(() => !initialAttCached);
  const [previewAtt, setPreviewAtt] = useState<AttendanceRecord | null>(null);
  const [attReviewNote, setAttReviewNote] = useState("");
  const [loadingMedia, setLoadingMedia] = useState(false);

  // Employees state
  const initialEmpCached = getCached<{ employees?: UserProfile[] }>(
    "/api/employees"
  );
  const [employees, setEmployees] = useState<UserProfile[]>(
    () => initialEmpCached?.employees || []
  );
  const [loadingEmp, setLoadingEmp] = useState(() => !initialEmpCached);
  const [showAddEmp, setShowAddEmp] = useState(false);
  const [empForm, setEmpForm] = useState({
    employee_code: "",
    name: "",
    email: "",
    password: "",
    role: "employee",
    department: "",
    position: "",
    manager_id: "",
    annual_leave_quota: 12,
    base_salary: 5000000,
    allowance: 500000,
    overtime_rate_per_hour: 35000,
    late_penalty_per_day: 25000,
  });
  const [editingEmp, setEditingEmp] = useState<UserProfile | null>(null);
  const [editEmpForm, setEditEmpForm] = useState({
    employee_code: "",
    name: "",
    email: "",
    role: "employee",
    department: "",
    position: "",
    manager_id: "",
    annual_leave_quota: 12,
    annual_leave_used: 0,
    base_salary: 5000000,
    allowance: 500000,
    overtime_rate_per_hour: 35000,
    late_penalty_per_day: 25000,
  });
  const [resetPwEmp, setResetPwEmp] = useState<UserProfile | null>(null);
  const [resetPwValue, setResetPwValue] = useState("");

  // Announcements state
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [loadingAnn, setLoadingAnn] = useState(false);
  const [annForm, setAnnForm] = useState<{
    title: string;
    content: string;
    category: AnnouncementCategory;
    priority: AnnouncementPriority;
    is_pinned: boolean;
  }>({
    title: "",
    content: "",
    category: "info",
    priority: "normal",
    is_pinned: false,
  });

  // Settings form
  const [settingsForm, setSettingsForm] = useState({
    company_name: settings?.company_name || "NusantaraHR",
    office_name: settings?.office_name || "Head Office",
    office_lat: String(settings?.office_lat ?? -6.175392),
    office_lng: String(settings?.office_lng ?? 106.827153),
    office_radius_m: String(settings?.office_radius_m ?? 250),
    work_start_time: settings?.work_start_time || "08:00",
    late_tolerance_minutes: String(settings?.late_tolerance_minutes ?? 15),
    work_end_time: settings?.work_end_time || "17:00",
  });

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (settings) {
      setSettingsForm({
        company_name: settings.company_name,
        office_name: settings.office_name,
        office_lat: String(settings.office_lat),
        office_lng: String(settings.office_lng),
        office_radius_m: String(settings.office_radius_m),
        work_start_time: settings.work_start_time,
        late_tolerance_minutes: String(settings.late_tolerance_minutes),
        work_end_time: settings.work_end_time,
      });
    }
  }, [settings]);

  const loadRequests = useCallback(
    async (force = false) => {
      const params = new URLSearchParams({
        scope: "all",
        type: typeFilter,
        status: statusFilter,
      });
      const url = `/api/requests?${params.toString()}`;
      const cached = !force
        ? getCached<{ requests?: HrRequestRecord[] }>(url)
        : null;
      if (cached?.requests) {
        setRequests(cached.requests);
        setLoadingReq(false);
      } else if (!force) {
        setLoadingReq(true);
      }
      try {
        const data = await fetchWithCache<{ requests?: HrRequestRecord[] }>(
          url,
          { force }
        );
        if (data?.requests) {
          setRequests(data.requests);
        }
      } finally {
        setLoadingReq(false);
      }
    },
    [typeFilter, statusFilter]
  );

  const loadAttendance = useCallback(
    async (selectedMonth: string, force = false) => {
      const url = `/api/attendance?scope=all&month=${encodeURIComponent(selectedMonth)}`;
      const cached = !force
        ? getCached<{ records?: AttendanceRecord[] }>(url)
        : null;
      if (cached?.records) {
        setAttendanceList(cached.records);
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
          setAttendanceList(data.records);
        }
      } finally {
        setLoadingAtt(false);
      }
    },
    []
  );

  const loadEmployees = useCallback(async (force = false) => {
    const url = "/api/employees";
    const cached = !force
      ? getCached<{ employees?: UserProfile[] }>(url)
      : null;
    if (cached?.employees) {
      setEmployees(cached.employees);
      setLoadingEmp(false);
    } else if (!force) {
      setLoadingEmp(true);
    }
    try {
      const data = await fetchWithCache<{ employees?: UserProfile[] }>(url, {
        force,
      });
      if (data?.employees) {
        setEmployees(data.employees);
      }
    } finally {
      setLoadingEmp(false);
    }
  }, []);

  const loadAnnouncements = useCallback(async (force = false) => {
    const url = "/api/announcements";
    const cached = !force
      ? getCached<{ announcements?: AnnouncementRecord[] }>(url)
      : null;
    if (cached?.announcements) {
      setAnnouncements(cached.announcements);
      setLoadingAnn(false);
    } else if (!force) {
      setLoadingAnn(true);
    }
    try {
      const data = await fetchWithCache<{
        announcements?: AnnouncementRecord[];
      }>(url, { force });
      if (data?.announcements) {
        setAnnouncements(data.announcements);
      }
    } finally {
      setLoadingAnn(false);
    }
  }, []);

  async function openReviewModal(req: HrRequestRecord) {
    setReviewTarget(req);
    setReviewNote(req.review_note || "");
    if (!req.has_attachment || req.attachment_data) return;
    setLoadingMedia(true);
    try {
      const res = await fetch(`/api/requests/${req.id}`);
      if (res.ok) {
        const data = await res.json();
        setReviewTarget((prev) =>
          prev && prev.id === req.id
            ? { ...prev, attachment_data: data.attachment_data ?? null }
            : prev
        );
      }
    } finally {
      setLoadingMedia(false);
    }
  }

  async function openAttModal(rec: AttendanceRecord) {
    setPreviewAtt(rec);
    setAttReviewNote(rec.approval_note || "");
    const needsPhotos =
      (rec.has_clock_in_photo && !rec.clock_in_photo) ||
      (rec.has_clock_out_photo && !rec.clock_out_photo);
    if (!needsPhotos) return;
    setLoadingMedia(true);
    try {
      const res = await fetch(`/api/attendance/${rec.id}`);
      if (res.ok) {
        const data = await res.json();
        setPreviewAtt((prev) =>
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
    if (activeTab === "approvals") loadRequests();
    if (activeTab === "attendance") loadAttendance(month);
    if (activeTab === "employees") loadEmployees();
    if (activeTab === "announcements") loadAnnouncements();
  }, [
    activeTab,
    month,
    loadRequests,
    loadAttendance,
    loadEmployees,
    loadAnnouncements,
  ]);

  async function handleReview(action: "approve" | "reject") {
    if (!reviewTarget) return;
    setProcessingId(reviewTarget.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/requests/${reviewTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, review_note: reviewNote }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Failed to process request.",
        });
        return;
      }
      setFeedback({ type: "success", text: data.message });
      setReviewTarget(null);
      setReviewNote("");
      invalidateCache("/api/requests");
      invalidateCache("/api/attendance");
      await loadRequests(true);
      onUpdated();
    } finally {
      setProcessingId(null);
    }
  }

  async function handleCreateEmployee(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/employees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(empForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: data.error || "Failed to add employee.",
      });
      return;
    }
    setFeedback({ type: "success", text: data.message });
    setShowAddEmp(false);
    setEmpForm({
      employee_code: "",
      name: "",
      email: "",
      password: "",
      role: "employee",
      department: "",
      position: "",
      manager_id: "",
      annual_leave_quota: 12,
      base_salary: 5000000,
      allowance: 500000,
      overtime_rate_per_hour: 35000,
      late_penalty_per_day: 25000,
    });
    invalidateCache("/api/employees");
    invalidateCache("/api/org");
    await loadEmployees(true);
    onUpdated();
  }

  function openEditEmployee(emp: UserProfile) {
    setEditingEmp(emp);
    setEditEmpForm({
      employee_code: emp.employee_code,
      name: emp.name,
      email: emp.email,
      role: emp.role,
      department: emp.department,
      position: emp.position,
      manager_id: emp.manager_id ? String(emp.manager_id) : "",
      annual_leave_quota: emp.annual_leave_quota,
      annual_leave_used: emp.annual_leave_used,
      base_salary: emp.base_salary ?? 5000000,
      allowance: emp.allowance ?? 500000,
      overtime_rate_per_hour: emp.overtime_rate_per_hour ?? 35000,
      late_penalty_per_day: emp.late_penalty_per_day ?? 25000,
    });
  }

  async function handleReviewAttendanceHrd(
    attId: number,
    action: "approve" | "reject"
  ) {
    setFeedback(null);
    const res = await fetch(`/api/attendance/${attId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, approval_note: attReviewNote }),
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
    setPreviewAtt(null);
    setAttReviewNote("");
    invalidateCache("/api/attendance");
    await loadAttendance(month, true);
    onUpdated();
  }

  async function handleUpdateEmployee(e: React.FormEvent) {
    e.preventDefault();
    if (!editingEmp) return;
    setFeedback(null);
    const res = await fetch(`/api/employees/${editingEmp.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editEmpForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: data.error || "Failed to update employee.",
      });
      return;
    }
    setFeedback({ type: "success", text: data.message });
    setEditingEmp(null);
    invalidateCache("/api/employees");
    invalidateCache("/api/org");
    await loadEmployees(true);
    onUpdated();
  }

  async function handleToggleActive(emp: UserProfile) {
    setFeedback(null);
    const res = await fetch(`/api/employees/${emp.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggle_active",
        is_active: !emp.is_active,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: data.error || "Failed to update employee status.",
      });
      return;
    }
    setFeedback({ type: "success", text: data.message });
    invalidateCache("/api/employees");
    invalidateCache("/api/org");
    await loadEmployees(true);
    onUpdated();
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetPwEmp) return;
    setFeedback(null);
    const res = await fetch(`/api/employees/${resetPwEmp.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reset_password",
        new_password: resetPwValue,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: data.error || "Failed to reset password.",
      });
      return;
    }
    setFeedback({
      type: "success",
      text: `Password for ${resetPwEmp.name} has been reset.`,
    });
    setResetPwEmp(null);
    setResetPwValue("");
  }

  async function handleCreateAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/announcements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(annForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: data.error || "Failed to create announcement.",
      });
      return;
    }
    setFeedback({ type: "success", text: data.message });
    setAnnForm({
      title: "",
      content: "",
      category: "info",
      priority: "normal",
      is_pinned: false,
    });
    invalidateCache("/api/announcements");
    await loadAnnouncements(true);
    onUpdated();
  }

  async function handleTogglePin(ann: AnnouncementRecord) {
    const res = await fetch(`/api/announcements/${ann.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_pinned: !ann.is_pinned }),
    });
    if (res.ok) {
      invalidateCache("/api/announcements");
      await loadAnnouncements(true);
      onUpdated();
    }
  }

  async function handleChangeAnnouncementPriority(
    ann: AnnouncementRecord,
    nextPriority: AnnouncementPriority
  ) {
    const res = await fetch(`/api/announcements/${ann.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ priority: nextPriority }),
    });
    if (res.ok) {
      const data = await res.json();
      setFeedback({
        type: "success",
        text: data.message || "Announcement status updated.",
      });
      invalidateCache("/api/announcements");
      await loadAnnouncements(true);
      onUpdated();
    }
  }

  async function handleDeleteAnnouncement(id: number) {
    const res = await fetch(`/api/announcements/${id}`, { method: "DELETE" });
    if (res.ok) {
      setFeedback({ type: "success", text: "Announcement deleted successfully." });
      invalidateCache("/api/announcements");
      await loadAnnouncements(true);
      onUpdated();
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_name: settingsForm.company_name,
        office_name: settingsForm.office_name,
        office_lat: Number(settingsForm.office_lat),
        office_lng: Number(settingsForm.office_lng),
        office_radius_m: Number(settingsForm.office_radius_m),
        work_start_time: settingsForm.work_start_time,
        late_tolerance_minutes: Number(settingsForm.late_tolerance_minutes),
        work_end_time: settingsForm.work_end_time,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: data.error || "Failed to save settings.",
      });
      return;
    }
    setFeedback({ type: "success", text: data.message });
    onUpdated();
  }

  function useCurrentGpsForOffice() {
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setSettingsForm((prev) => ({
        ...prev,
        office_lat: pos.coords.latitude.toFixed(6),
        office_lng: pos.coords.longitude.toFixed(6),
      }));
    });
  }

  function exportAttendanceCsv() {
    const header = [
      "Date",
      "Employee ID",
      "Name",
      "Department",
      "Mode",
      "Clock In",
      "In Status",
      "Distance (m)",
      "Clock Out",
      "Out Status",
    ];
    const rows = attendanceList.map((r) => [
      r.work_date,
      r.employee_code || "",
      `"${(r.employee_name || "").replaceAll('"', '""')}"`,
      `"${(r.department || "").replaceAll('"', '""')}"`,
      WORK_MODE_LABELS[r.work_mode] || r.work_mode,
      formatTimeWIB(r.clock_in_at),
      r.clock_in_status || "-",
      r.clock_in_distance_m ?? "-",
      formatTimeWIB(r.clock_out_at),
      r.clock_out_status || "-",
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-recap-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Sub-Navigation Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-1.5 flex items-center gap-1.5 overflow-x-auto">
        <button
          type="button"
          onClick={() => {
            setActiveTab("approvals");
            setFeedback(null);
          }}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer ${
            activeTab === "approvals"
              ? "bg-indigo-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <ClipboardCheck className="w-4 h-4 shrink-0" />
          Approvals
        </button>
        <button
          type="button"
          onMouseEnter={() =>
            prefetchUrl(
              `/api/attendance?scope=all&month=${encodeURIComponent(month)}`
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
          Attendance
        </button>
        <button
          type="button"
          onMouseEnter={() =>
            prefetchUrl(
              `/api/payrolls?scope=all&month=${encodeURIComponent(month)}`
            )
          }
          onClick={() => {
            setActiveTab("payroll");
            setFeedback(null);
          }}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer ${
            activeTab === "payroll"
              ? "bg-indigo-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Banknote className="w-4 h-4 shrink-0" />
          Payroll
        </button>
        <button
          type="button"
          onMouseEnter={() =>
            prefetchUrl("/api/consultations?scope=all&entry_type=all&status=all")
          }
          onClick={() => {
            setActiveTab("consultations");
            setFeedback(null);
          }}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer ${
            activeTab === "consultations"
              ? "bg-indigo-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <HeartHandshake className="w-4 h-4 shrink-0" />
          HR Care
        </button>
        <button
          type="button"
          onMouseEnter={() => prefetchUrl("/api/documents?scope=all")}
          onClick={() => {
            setActiveTab("documents");
            setFeedback(null);
          }}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer ${
            activeTab === "documents"
              ? "bg-indigo-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <BookOpen className="w-4 h-4 shrink-0" />
          SOP &amp; PP
        </button>
        <button
          type="button"
          onMouseEnter={() => prefetchUrl("/api/employees")}
          onClick={() => {
            setActiveTab("employees");
            setFeedback(null);
          }}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer ${
            activeTab === "employees"
              ? "bg-indigo-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          Employees
        </button>
        <button
          type="button"
          onMouseEnter={() => prefetchUrl("/api/announcements")}
          onClick={() => {
            setActiveTab("announcements");
            setFeedback(null);
          }}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer ${
            activeTab === "announcements"
              ? "bg-indigo-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Megaphone className="w-4 h-4 shrink-0" />
          Announcements
        </button>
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

      {/* TAB 1: APPROVALS */}
      {activeTab === "approvals" && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Employee Leave, Overtime &amp; Correction Requests (Step 2 HR)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Step 2 Final Approval — HR Admin finalizes requests after Direct
                Manager (Step 1) approval.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 bg-white"
              >
                <option value="all">All Types</option>
                <option value="cuti">Leave Request</option>
                <option value="sakit">Sick Leave</option>
                <option value="izin_pulang_cepat">Early Leave</option>
                <option value="izin_datang_terlambat">Late Arrival</option>
                <option value="lembur">Overtime</option>
                <option value="koreksi_absensi">Attendance Correction</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="pending_hr">Ready for HR (Step 2)</option>
                <option value="pending_manager">Awaiting Manager (Step 1)</option>
                <option value="approved">Approved (2/2)</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                  <th className="py-3 px-5">Employee</th>
                  <th className="py-3 px-4">Request</th>
                  <th className="py-3 px-4">Date / Time</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loadingReq ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-slate-400"
                    >
                      Loading requests...
                    </td>
                  </tr>
                ) : requests.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-slate-400"
                    >
                      No requests match the selected filters.
                    </td>
                  </tr>
                ) : (
                  requests.map((req) => (
                    <tr
                      key={req.id}
                      className="hover:bg-slate-50/70 transition"
                    >
                      <td className="py-3.5 px-5">
                        <p className="font-bold text-slate-900 text-sm">
                          {req.employee_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {req.employee_code} • {req.department}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <RequestTypeBadge type={req.request_type} />
                        {req.sub_category && (
                          <p className="text-xs text-slate-600 mt-1">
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
                          onClick={() => openReviewModal(req)}
                          className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer ${
                            req.status === "pending_hr"
                              ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                              : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {req.status === "pending_hr"
                            ? "Review (Step 2)"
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

      {/* TAB 2: ATTENDANCE RECAP */}
      {activeTab === "attendance" && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Company Attendance Recap
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Monitor employee clock-in/out times, GPS distance, and selfie
                photos.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              />
              <button
                type="button"
                onClick={exportAttendanceCsv}
                disabled={attendanceList.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                  <th className="py-3 px-5">Date</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4">Clock In</th>
                  <th className="py-3 px-4">Clock Out</th>
                  <th className="py-3 px-4">Approval</th>
                  <th className="py-3 px-4 text-right">Photo &amp; GPS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loadingAtt ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-10 text-center text-slate-400"
                    >
                      Loading attendance recap...
                    </td>
                  </tr>
                ) : attendanceList.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-10 text-center text-slate-400"
                    >
                      No attendance records for this month.
                    </td>
                  </tr>
                ) : (
                  attendanceList.map((rec) => (
                    <tr
                      key={rec.id}
                      className="hover:bg-slate-50/70 transition"
                    >
                      <td className="py-3.5 px-5 font-semibold text-slate-900 whitespace-nowrap text-xs">
                        {formatDateID(rec.work_date)}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900 text-xs">
                          {rec.employee_name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {rec.employee_code} • {rec.department}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-700">
                          {WORK_MODE_LABELS[rec.work_mode] || rec.work_mode}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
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
                      <td className="py-3.5 px-4 whitespace-nowrap">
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
                      <td className="py-3.5 px-4 whitespace-nowrap">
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
                        <button
                          type="button"
                          onClick={() => openAttModal(rec)}
                          className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1.5 rounded-lg cursor-pointer ${
                            rec.approval_status === "pending_hr"
                              ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                              : "text-indigo-600 hover:text-indigo-800 bg-indigo-50"
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {rec.approval_status === "pending_hr"
                            ? "Review (Step 2)"
                            : "Proof"}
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

      {/* TAB 2B: PAYROLL & PAYSLIPS */}
      {activeTab === "payroll" && (
        <HrdPayrollTab settings={settings} onFeedback={setFeedback} />
      )}

      {/* TAB 2C: HR CARE CONSULTATIONS & ANONYMOUS FEEDBACK */}
      {activeTab === "consultations" && (
        <HrdConsultationsTab onFeedback={setFeedback} onUpdated={onUpdated} />
      )}

      {/* TAB 2D: SOP & COMPANY REGULATIONS */}
      {activeTab === "documents" && (
        <HrdDocumentsTab canManage={isHrdManager} onFeedback={setFeedback} />
      )}

      {/* TAB 3: EMPLOYEES & COMPANY SETTINGS */}
      {activeTab === "employees" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Employee Directory */}
          <div className="xl:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Employee Directory &amp; Leave Quota
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Add, edit profiles/salaries, reset passwords, or deactivate
                  accounts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddEmp((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Employee
              </button>
            </div>

            {showAddEmp && (
              <form
                onSubmit={handleCreateEmployee}
                className="p-5 bg-indigo-50/50 border-b border-indigo-100 space-y-3"
              >
                <p className="text-xs font-bold text-indigo-900">
                  Add New Employee Account
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    placeholder="Employee ID (e.g. EMP-004)"
                    value={empForm.employee_code}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, employee_code: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <input
                    required
                    placeholder="Full Name"
                    value={empForm.name}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, name: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <input
                    required
                    type="email"
                    placeholder="Work Email"
                    value={empForm.email}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, email: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <input
                    required
                    type="password"
                    minLength={6}
                    placeholder="Password (min. 6 chars)"
                    value={empForm.password}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, password: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <input
                    required
                    placeholder="Department (e.g. Operations)"
                    value={empForm.department}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, department: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <input
                    required
                    placeholder="Job Title (e.g. Front Office)"
                    value={empForm.position}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, position: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <select
                    value={empForm.role}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, role: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  >
                    <option value="employee">Role: Employee</option>
                    <option value="hrd">Role: HR Admin</option>
                  </select>
                  <select
                    value={empForm.manager_id}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, manager_id: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  >
                    <option value="">Direct Manager: None (Top Level)</option>
                    {employees
                      .filter((m) => m.is_active)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          Manager: {m.name} ({m.position})
                        </option>
                      ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    placeholder="Annual Leave Quota"
                    value={empForm.annual_leave_quota}
                    onChange={(e) =>
                      setEmpForm({
                        ...empForm,
                        annual_leave_quota: Number(e.target.value),
                      })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Base Salary (IDR)"
                    value={empForm.base_salary}
                    onChange={(e) =>
                      setEmpForm({
                        ...empForm,
                        base_salary: Number(e.target.value),
                      })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Fixed Allowance (IDR)"
                    value={empForm.allowance}
                    onChange={(e) =>
                      setEmpForm({
                        ...empForm,
                        allowance: Number(e.target.value),
                      })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddEmp(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
                  >
                    Save Employee
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-3">Position</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Leave Left</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {loadingEmp ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 text-center text-slate-400"
                      >
                        Loading employees...
                      </td>
                    </tr>
                  ) : (
                    employees.map((emp) => (
                      <tr
                        key={emp.id}
                        className={`hover:bg-slate-50/70 ${
                          !emp.is_active ? "opacity-60 bg-slate-50/40" : ""
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <p className="font-bold text-slate-900 text-xs">
                              {emp.name}
                            </p>
                            {emp.role === "hrd" && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                                HR
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {emp.employee_code} • {emp.email}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-700">
                          <p className="font-semibold">{emp.position}</p>
                          <p className="text-[11px] text-slate-500">
                            {emp.department}
                            {emp.manager_name
                              ? ` • Mgr: ${emp.manager_name}`
                              : ""}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              emp.is_active
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {emp.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-xs font-bold text-slate-800 whitespace-nowrap">
                          {Math.max(
                            0,
                            emp.annual_leave_quota - emp.annual_leave_used
                          )}{" "}
                          / {emp.annual_leave_quota} d
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              title="Edit Employee"
                              onClick={() => openEditEmployee(emp)}
                              className="p-1.5 rounded-lg text-indigo-600 bg-indigo-50 hover:bg-indigo-100 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Reset Password"
                              onClick={() => {
                                setResetPwEmp(emp);
                                setResetPwValue("");
                              }}
                              className="p-1.5 rounded-lg text-amber-700 bg-amber-50 hover:bg-amber-100 cursor-pointer"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>
                            {emp.id !== currentUserId && (
                              <button
                                type="button"
                                title={
                                  emp.is_active
                                    ? "Deactivate Account"
                                    : "Reactivate Account"
                                }
                                onClick={() => handleToggleActive(emp)}
                                className={`p-1.5 rounded-lg cursor-pointer ${
                                  emp.is_active
                                    ? "text-rose-600 bg-rose-50 hover:bg-rose-100"
                                    : "text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
                                }`}
                              >
                                <Power className="w-3.5 h-3.5" />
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

          {/* Company & Office GPS Settings */}
          <div className="xl:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
            <div className="flex items-center gap-2.5 mb-5">
              <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                <Settings className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Office &amp; GPS Settings
                </h3>
                <p className="text-xs text-slate-500">
                  Office geofence coordinates &amp; standard hours
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Company Name
                </label>
                <input
                  value={settingsForm.company_name}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      company_name: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Office Location Name
                </label>
                <input
                  value={settingsForm.office_name}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      office_name: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Latitude
                  </label>
                  <input
                    value={settingsForm.office_lat}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        office_lat: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Longitude
                  </label>
                  <input
                    value={settingsForm.office_lng}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        office_lng: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={useCurrentGpsForOffice}
                className="w-full py-2 px-3 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                Use My Current GPS Location
              </button>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Radius (m)
                  </label>
                  <input
                    type="number"
                    value={settingsForm.office_radius_m}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        office_radius_m: e.target.value,
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Start
                  </label>
                  <input
                    type="time"
                    value={settingsForm.work_start_time}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        work_start_time: e.target.value,
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    End
                  </label>
                  <input
                    type="time"
                    value={settingsForm.work_end_time}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        work_end_time: e.target.value,
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Late Grace Period (Minutes)
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={settingsForm.late_tolerance_minutes}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      late_tolerance_minutes: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold cursor-pointer"
              >
                Save Office Settings
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 4: ANNOUNCEMENTS */}
      {activeTab === "announcements" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
            <div className="flex items-center gap-2.5 mb-5">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Megaphone className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Create Announcement
                </h3>
                <p className="text-xs text-slate-500">
                  Published immediately on every employee&apos;s Dashboard
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateAnnouncement} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Title
                </label>
                <input
                  required
                  minLength={3}
                  maxLength={180}
                  placeholder="e.g. Public Holiday Schedule & Office Notice"
                  value={annForm.title}
                  onChange={(e) =>
                    setAnnForm({ ...annForm, title: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Announcement Status
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        value: "normal" as AnnouncementPriority,
                        label: "Normal",
                        icon: Info,
                        activeClass:
                          "bg-emerald-50 border-emerald-500 text-emerald-800 ring-2 ring-emerald-500/20",
                      },
                      {
                        value: "warning" as AnnouncementPriority,
                        label: "Warning",
                        icon: AlertTriangle,
                        activeClass:
                          "bg-amber-50 border-amber-500 text-amber-800 ring-2 ring-amber-500/20",
                      },
                      {
                        value: "critical" as AnnouncementPriority,
                        label: "Critical",
                        icon: AlertOctagon,
                        activeClass:
                          "bg-rose-50 border-rose-500 text-rose-800 ring-2 ring-rose-500/20",
                      },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = annForm.priority === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          setAnnForm({ ...annForm, priority: opt.value })
                        }
                        className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                          active
                            ? opt.activeClass
                            : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Category
                </label>
                <select
                  value={annForm.category}
                  onChange={(e) =>
                    setAnnForm({
                      ...annForm,
                      category: e.target.value as AnnouncementCategory,
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="info">General Information</option>
                  <option value="penting">Important / Urgent</option>
                  <option value="acara">Company Event</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Announcement Content
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={5}
                  placeholder="Write the full announcement details for employees..."
                  value={annForm.content}
                  onChange={(e) =>
                    setAnnForm({ ...annForm, content: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={annForm.is_pinned}
                  onChange={(e) =>
                    setAnnForm({ ...annForm, is_pinned: e.target.checked })
                  }
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Pin to the top of the Dashboard
              </label>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold cursor-pointer"
              >
                Publish Announcement
              </button>
            </form>
          </div>

          <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                Active Announcements
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pin important notices or remove outdated announcements.
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {loadingAnn ? (
                <div className="p-8 text-center text-sm text-slate-400">
                  Loading announcements...
                </div>
              ) : announcements.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-400">
                  No announcements published yet.
                </div>
              ) : (
                announcements.map((ann) => (
                  <div
                    key={ann.id}
                    className="p-5 hover:bg-slate-50/70 transition flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <AnnouncementPriorityBadge priority={ann.priority} />
                        <AnnouncementCategoryBadge category={ann.category} />
                        {ann.is_pinned && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                            <Pin className="w-3 h-3" />
                            Pinned
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400">
                          {formatDateID(ann.created_at)} •{" "}
                          {ann.author_name || "HR"}
                        </span>
                      </div>
                      <h4 className="font-bold text-slate-900 text-sm">
                        {ann.title}
                      </h4>
                      <p className="text-xs text-slate-600 mt-1 whitespace-pre-wrap leading-relaxed">
                        {ann.content}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <select
                        aria-label="Change announcement status"
                        value={ann.priority || "normal"}
                        onChange={(e) =>
                          handleChangeAnnouncementPriority(
                            ann,
                            e.target.value as AnnouncementPriority
                          )
                        }
                        className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                      >
                        <option value="normal">Normal</option>
                        <option value="warning">Warning</option>
                        <option value="critical">Critical</option>
                      </select>
                      <button
                        type="button"
                        title={ann.is_pinned ? "Unpin" : "Pin to top"}
                        onClick={() => handleTogglePin(ann)}
                        className={`p-2 rounded-lg cursor-pointer ${
                          ann.is_pinned
                            ? "bg-amber-100 text-amber-700"
                            : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Delete Announcement"
                        onClick={() => handleDeleteAnnouncement(ann.id)}
                        className="p-2 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* REVIEW MODAL */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-slate-900">
                  Review Employee Request
                </h4>
                <p className="text-xs text-slate-500">
                  {reviewTarget.employee_name} ({reviewTarget.employee_code})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <RequestTypeBadge type={reviewTarget.request_type} />
                <RequestStatusBadge status={reviewTarget.status} />
                {reviewTarget.sub_category && (
                  <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full">
                    {reviewTarget.sub_category}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200/70 text-xs">
                <div>
                  <p className="text-slate-500">Date</p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {formatDateID(reviewTarget.start_date)}
                    {reviewTarget.end_date !== reviewTarget.start_date
                      ? ` – ${formatDateID(reviewTarget.end_date)}`
                      : ""}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">
                    {reviewTarget.request_type === "lembur"
                      ? "Overtime Hours"
                      : reviewTarget.request_type === "koreksi_absensi"
                        ? "Corrected Time"
                        : reviewTarget.requested_time
                          ? "Permission Time"
                          : "Duration"}
                  </p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {reviewTarget.request_type === "lembur"
                      ? `${reviewTarget.requested_time} – ${reviewTarget.end_time} WITA (${reviewTarget.duration_hours ?? 0} hrs)`
                      : reviewTarget.request_type === "koreksi_absensi"
                        ? `${reviewTarget.requested_time ? `In ${reviewTarget.requested_time}` : ""}${reviewTarget.requested_time && reviewTarget.end_time ? " • " : ""}${reviewTarget.end_time ? `Out ${reviewTarget.end_time}` : ""} WITA`
                        : reviewTarget.requested_time
                          ? `${reviewTarget.requested_time} WITA`
                          : `${reviewTarget.total_days} Day(s)`}
                  </p>
                </div>
              </div>

              {reviewTarget.request_type === "koreksi_absensi" &&
                reviewTarget.status === "pending_hr" && (
                  <div className="rounded-xl bg-teal-50 border border-teal-200 p-3 text-xs text-teal-800">
                    Finalizing this request will automatically update the
                    employee&apos;s attendance record on{" "}
                    <strong>{formatDateID(reviewTarget.start_date)}</strong>.
                  </div>
                )}

              <ApprovalStepper
                status={reviewTarget.status}
                managerStatus={reviewTarget.manager_status}
                managerName={reviewTarget.manager_name}
                managerReviewerName={reviewTarget.manager_reviewer_name}
                managerNote={reviewTarget.manager_note}
                hrReviewerName={reviewTarget.reviewer_name}
                hrNote={reviewTarget.review_note}
              />

              {(reviewTarget.status === "pending_manager" ||
                reviewTarget.status === "pending") && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
                  Awaiting Step 1 approval from Direct Manager{" "}
                  <strong>
                    ({reviewTarget.manager_name || "Assigned Manager"})
                  </strong>
                  . HR Admin can approve or reject once Step 1 is completed.
                </div>
              )}

              <div>
                <p className="text-xs font-bold text-slate-500 uppercase mb-1">
                  Requester Reason
                </p>
                <p className="text-sm text-slate-800 bg-slate-50 p-3.5 rounded-xl border border-slate-200/70 whitespace-pre-wrap">
                  {reviewTarget.reason}
                </p>
              </div>

              {reviewTarget.attachment_data ? (
                <div>
                  <p className="text-xs font-bold text-slate-500 uppercase mb-1.5">
                    Attachment ({reviewTarget.attachment_name})
                  </p>
                  {reviewTarget.attachment_data.startsWith("data:image/") ? (
                    <img
                      src={reviewTarget.attachment_data}
                      alt={reviewTarget.attachment_name || "Attachment"}
                      className="w-full max-h-64 object-contain rounded-xl border border-slate-200 bg-slate-50"
                    />
                  ) : (
                    <a
                      href={reviewTarget.attachment_data}
                      download={reviewTarget.attachment_name || "attachment"}
                      className="inline-flex items-center gap-2 text-xs font-bold text-indigo-600 bg-indigo-50 px-3.5 py-2 rounded-xl hover:bg-indigo-100"
                    >
                      <Download className="w-4 h-4" />
                      Download {reviewTarget.attachment_name}
                    </a>
                  )}
                </div>
              ) : reviewTarget.has_attachment && loadingMedia ? (
                <p className="text-xs text-slate-400">Loading attachment...</p>
              ) : null}

              {reviewTarget.status === "pending_hr" && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      HR Final Review Note (Step 2 — Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="Add a final approval comment or rejection reason..."
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>

                  <div className="flex items-center gap-3 pt-2">
                    <button
                      type="button"
                      disabled={processingId === reviewTarget.id}
                      onClick={() => handleReview("reject")}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-sm border border-rose-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={processingId === reviewTarget.id}
                      onClick={() => handleReview("approve")}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      Final Approve (2/2)
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* EDIT EMPLOYEE MODAL */}
      {editingEmp && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h4 className="font-bold text-slate-900">
                Edit Employee — {editingEmp.name}
              </h4>
              <button
                type="button"
                onClick={() => setEditingEmp(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleUpdateEmployee}
              className="p-6 overflow-y-auto space-y-3.5"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Employee ID
                  </label>
                  <input
                    required
                    value={editEmpForm.employee_code}
                    onChange={(e) =>
                      setEditEmpForm({
                        ...editEmpForm,
                        employee_code: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    required
                    value={editEmpForm.name}
                    onChange={(e) =>
                      setEditEmpForm({ ...editEmpForm, name: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Work Email
                  </label>
                  <input
                    required
                    type="email"
                    value={editEmpForm.email}
                    onChange={(e) =>
                      setEditEmpForm({ ...editEmpForm, email: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Department
                  </label>
                  <input
                    required
                    value={editEmpForm.department}
                    onChange={(e) =>
                      setEditEmpForm({
                        ...editEmpForm,
                        department: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Job Title
                  </label>
                  <input
                    required
                    value={editEmpForm.position}
                    onChange={(e) =>
                      setEditEmpForm({
                        ...editEmpForm,
                        position: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Direct Manager (Supervisor)
                  </label>
                  <select
                    value={editEmpForm.manager_id}
                    onChange={(e) =>
                      setEditEmpForm({
                        ...editEmpForm,
                        manager_id: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  >
                    <option value="">Top Level (No Direct Manager)</option>
                    {employees
                      .filter((m) => m.id !== editingEmp.id && m.is_active)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.position} — {m.department})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Access Role
                  </label>
                  <select
                    value={editEmpForm.role}
                    disabled={editingEmp.id === currentUserId}
                    onChange={(e) =>
                      setEditEmpForm({ ...editEmpForm, role: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white disabled:bg-slate-100"
                  >
                    <option value="employee">Employee</option>
                    <option value="hrd">HR Admin</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Leave Quota
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={editEmpForm.annual_leave_quota}
                      onChange={(e) =>
                        setEditEmpForm({
                          ...editEmpForm,
                          annual_leave_quota: Number(e.target.value),
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Used
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={editEmpForm.annual_leave_used}
                      onChange={(e) =>
                        setEditEmpForm({
                          ...editEmpForm,
                          annual_leave_used: Number(e.target.value),
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Base Salary (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editEmpForm.base_salary}
                    onChange={(e) =>
                      setEditEmpForm({
                        ...editEmpForm,
                        base_salary: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fixed Allowance (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editEmpForm.allowance}
                    onChange={(e) =>
                      setEditEmpForm({
                        ...editEmpForm,
                        allowance: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Overtime Rate / Hr (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editEmpForm.overtime_rate_per_hour}
                    onChange={(e) =>
                      setEditEmpForm({
                        ...editEmpForm,
                        overtime_rate_per_hour: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Late Penalty / Day (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editEmpForm.late_penalty_per_day}
                    onChange={(e) =>
                      setEditEmpForm({
                        ...editEmpForm,
                        late_penalty_per_day: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingEmp(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESET PASSWORD MODAL */}
      {resetPwEmp && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h4 className="font-bold text-slate-900">
                Reset Employee Password
              </h4>
              <button
                type="button"
                onClick={() => setResetPwEmp(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="p-6 space-y-4">
              <p className="text-xs text-slate-600">
                Enter a new password for{" "}
                <strong>
                  {resetPwEmp.name} ({resetPwEmp.email})
                </strong>
                .
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  New Password (min. 6 characters)
                </label>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={resetPwValue}
                  onChange={(e) => setResetPwValue(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetPwEmp(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                >
                  Reset Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ATTENDANCE PHOTO/LOCATION MODAL */}
      {previewAtt && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-slate-900">
                  {previewAtt.employee_name} — {formatDateID(previewAtt.work_date)}
                </h4>
                <p className="text-xs text-slate-500">
                  {previewAtt.employee_code} • {previewAtt.department} • Mode{" "}
                  {WORK_MODE_LABELS[previewAtt.work_mode] ||
                    previewAtt.work_mode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewAtt(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase text-slate-500">
                  Clock In ({formatTimeWIB(previewAtt.clock_in_at)})
                </p>
                {previewAtt.clock_in_photo ? (
                  <img
                    src={previewAtt.clock_in_photo}
                    alt="Clock-In Photo"
                    className="w-full aspect-[4/3] object-cover rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="w-full aspect-[4/3] rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                    {loadingMedia && previewAtt.has_clock_in_photo
                      ? "Loading photo..."
                      : "No photo"}
                  </div>
                )}
                <p className="text-xs text-slate-600">
                  {previewAtt.clock_in_address || "-"}
                </p>
                {previewAtt.clock_in_lat !== null &&
                  previewAtt.clock_in_lng !== null && (
                    <a
                      href={`https://www.google.com/maps?q=${previewAtt.clock_in_lat},${previewAtt.clock_in_lng}`}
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
                <p className="text-xs font-bold uppercase text-slate-500">
                  Clock Out ({formatTimeWIB(previewAtt.clock_out_at)})
                </p>
                {previewAtt.clock_out_photo ? (
                  <img
                    src={previewAtt.clock_out_photo}
                    alt="Clock-Out Photo"
                    className="w-full aspect-[4/3] object-cover rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="w-full aspect-[4/3] rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                    {loadingMedia && previewAtt.has_clock_out_photo
                      ? "Loading photo..."
                      : "Not clocked out yet"}
                  </div>
                )}
                <p className="text-xs text-slate-600">
                  {previewAtt.clock_out_address || "-"}
                </p>
                {previewAtt.clock_out_lat !== null &&
                  previewAtt.clock_out_lng !== null && (
                    <a
                      href={`https://www.google.com/maps?q=${previewAtt.clock_out_lat},${previewAtt.clock_out_lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Open in Google Maps
                    </a>
                  )}
              </div>
              <div className="sm:col-span-2 pt-3 border-t border-slate-100 space-y-3">
                <ApprovalStepper
                  status={previewAtt.approval_status}
                  managerStatus={previewAtt.manager_approval_status}
                  managerName={previewAtt.manager_name}
                  managerReviewerName={previewAtt.manager_approver_name}
                  managerNote={previewAtt.manager_approval_note}
                  hrReviewerName={previewAtt.approver_name}
                  hrNote={previewAtt.approval_note}
                />

                {(previewAtt.approval_status === "pending_manager" ||
                  previewAtt.approval_status === "pending") && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
                    Awaiting Step 1 verification from Direct Manager{" "}
                    <strong>
                      ({previewAtt.manager_name || "Assigned Manager"})
                    </strong>
                    . HR Admin can finalize once approved by the manager.
                  </div>
                )}

                {previewAtt.approval_status === "pending_hr" && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        HR Verification Note (Step 2 — Optional)
                      </label>
                      <input
                        value={attReviewNote}
                        onChange={(e) => setAttReviewNote(e.target.value)}
                        placeholder="Add an HR verification note..."
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleReviewAttendanceHrd(previewAtt.id, "reject")
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleReviewAttendanceHrd(previewAtt.id, "approve")
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Final Approve (2/2)
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
