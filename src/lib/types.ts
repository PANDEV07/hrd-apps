export type UserRole = "employee" | "hrd";

export type WorkMode = "WFO" | "WFH" | "Dinas";

export type RequestType =
  | "cuti"
  | "sakit"
  | "izin_pulang_cepat"
  | "izin_datang_terlambat"
  | "lembur"
  | "koreksi_absensi";

export type RequestStatus =
  | "pending"
  | "pending_manager"
  | "pending_hr"
  | "approved"
  | "rejected"
  | "cancelled";

export type StageDecision = "pending" | "approved" | "rejected" | "skipped";

export type AttendanceApprovalStatus =
  | "pending"
  | "pending_manager"
  | "pending_hr"
  | "approved"
  | "rejected";

export type AnnouncementCategory = "info" | "penting" | "acara";

export type AnnouncementPriority = "critical" | "warning" | "normal";

export type PayrollStatus = "draft" | "published" | "paid";

export type ConsultationEntryType = "appointment" | "feedback";

export type ConsultationMode =
  | "curhat"
  | "administrative"
  | "workplace_issue"
  | "career"
  | "other";

export type ConsultationStatus =
  | "open"
  | "scheduled"
  | "in_review"
  | "resolved"
  | "closed";

export type MeetingChannel = "in_person" | "online_call" | "online_chat";

export type NotificationCategory =
  | "request"
  | "attendance"
  | "payroll"
  | "care"
  | "announcement"
  | "general";

export type CompanyDocType = "SOP" | "PP";

export interface CompanyDocumentRecord {
  id: number;
  doc_code: string;
  doc_type: CompanyDocType;
  department: string;
  title: string;
  summary: string;
  content: string;
  attachment_name?: string | null;
  attachment_data?: string | null;
  has_attachment?: boolean;
  version: string;
  effective_date: string;
  is_published: boolean;
  created_by: number | null;
  author_name?: string | null;
  updated_at: string;
  created_at: string;
}

export interface NotificationRecord {
  id: number;
  user_id: number;
  category: NotificationCategory;
  title: string;
  message: string;
  target_tab: string;
  target_sub_tab: string | null;
  is_read: boolean;
  created_at: string;
}

export interface HrConsultationRecord {
  id: number;
  user_id: number | null;
  employee_name?: string;
  employee_code?: string;
  department?: string;
  position?: string;
  entry_type: ConsultationEntryType;
  mode: ConsultationMode;
  is_anonymous: boolean;
  subject: string;
  message: string;
  preferred_date: string | null;
  preferred_time: string | null;
  meeting_channel: MeetingChannel | null;
  status: ConsultationStatus;
  hr_response: string | null;
  scheduled_date: string | null;
  scheduled_time: string | null;
  meeting_link_or_room: string | null;
  handled_by: number | null;
  handler_name?: string | null;
  handled_at: string | null;
  message_count?: number;
  created_at: string;
  updated_at: string;
}

export interface ConsultationMessageRecord {
  id: number;
  consultation_id: number;
  sender_id: number | null;
  sender_role: "employee" | "hrd";
  sender_name: string;
  message: string;
  created_at: string;
}

export interface PublicHolidayRecord {
  id: number;
  holiday_date: string;
  year: number;
  name: string;
  religion: string;
  is_religious: boolean;
  note: string | null;
}

export interface UserProfile {
  id: number;
  employee_code: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  position: string;
  manager_id: number | null;
  manager_name?: string | null;
  annual_leave_quota: number;
  annual_leave_used: number;
  base_salary: number;
  allowance: number;
  overtime_rate_per_hour: number;
  late_penalty_per_day: number;
  is_active: boolean;
  created_at: string;
}

export interface OrgMember {
  id: number;
  employee_code: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  position: string;
  manager_id: number | null;
  manager_name: string | null;
  is_active: boolean;
}

export interface AttendanceRecord {
  id: number;
  user_id: number;
  employee_name?: string;
  employee_code?: string;
  department?: string;
  position?: string;
  manager_id?: number | null;
  manager_name?: string | null;
  work_date: string;
  clock_in_at: string | null;
  clock_in_lat: number | null;
  clock_in_lng: number | null;
  clock_in_address: string | null;
  clock_in_distance_m: number | null;
  clock_in_photo: string | null;
  has_clock_in_photo?: boolean;
  clock_in_status: "on_time" | "late" | null;
  clock_in_note: string | null;
  clock_out_at: string | null;
  clock_out_lat: number | null;
  clock_out_lng: number | null;
  clock_out_address: string | null;
  clock_out_distance_m: number | null;
  clock_out_photo: string | null;
  has_clock_out_photo?: boolean;
  clock_out_status: "normal" | "early_leave" | "overtime" | null;
  clock_out_note: string | null;
  work_mode: WorkMode;
  approval_status: AttendanceApprovalStatus;
  manager_approval_status?: StageDecision;
  manager_approved_by?: number | null;
  manager_approver_name?: string | null;
  manager_approved_at?: string | null;
  manager_approval_note?: string | null;
  approved_by: number | null;
  approver_name?: string | null;
  approved_at: string | null;
  approval_note: string | null;
  created_at: string;
}

export interface HrRequestRecord {
  id: number;
  user_id: number;
  employee_name?: string;
  employee_code?: string;
  department?: string;
  position?: string;
  manager_id?: number | null;
  manager_name?: string | null;
  request_type: RequestType;
  sub_category: string | null;
  start_date: string;
  end_date: string;
  total_days: number;
  requested_time: string | null;
  end_time: string | null;
  duration_hours: number | null;
  reason: string;
  attachment_name: string | null;
  attachment_data: string | null;
  has_attachment?: boolean;
  status: RequestStatus;
  manager_status?: StageDecision;
  manager_reviewed_by?: number | null;
  manager_reviewer_name?: string | null;
  manager_reviewed_at?: string | null;
  manager_note?: string | null;
  reviewed_by: number | null;
  reviewer_name?: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
}

export interface AnnouncementRecord {
  id: number;
  title: string;
  content: string;
  category: AnnouncementCategory;
  priority?: AnnouncementPriority;
  is_pinned: boolean;
  created_by: number | null;
  author_name?: string | null;
  created_at: string;
}

export interface PayrollRecord {
  id: number;
  user_id: number;
  employee_name?: string;
  employee_code?: string;
  department?: string;
  position?: string;
  period_month: string;
  base_salary: number;
  allowance: number;
  overtime_hours: number;
  overtime_pay: number;
  bonus: number;
  late_count: number;
  late_deduction: number;
  bpjs_deduction: number;
  other_deduction: number;
  net_salary: number;
  present_days: number;
  status: PayrollStatus;
  note: string | null;
  generated_by: number | null;
  published_at: string | null;
  created_at: string;
}

export interface CompanySettings {
  id: number;
  company_name: string;
  office_name: string;
  office_lat: number;
  office_lng: number;
  office_radius_m: number;
  work_start_time: string;
  late_tolerance_minutes: number;
  work_end_time: string;
}

export const REQUEST_TYPE_LABELS: Record<RequestType, string> = {
  cuti: "Leave Request",
  sakit: "Sick Leave",
  izin_pulang_cepat: "Early Leave Permission",
  izin_datang_terlambat: "Late Arrival Permission",
  lembur: "Overtime Request",
  koreksi_absensi: "Attendance Correction",
};

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  pending: "Awaiting Manager",
  pending_manager: "Awaiting Manager (0/2)",
  pending_hr: "Awaiting HR (1/2)",
  approved: "Approved (2/2)",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

export const ATTENDANCE_APPROVAL_LABELS: Record<
  AttendanceApprovalStatus,
  string
> = {
  pending: "Awaiting Manager",
  pending_manager: "Awaiting Manager (0/2)",
  pending_hr: "Awaiting HR (1/2)",
  approved: "Approved (2/2)",
  rejected: "Rejected",
};

export const ANNOUNCEMENT_CATEGORY_LABELS: Record<AnnouncementCategory, string> = {
  info: "Information",
  penting: "Important",
  acara: "Event",
};

export const ANNOUNCEMENT_PRIORITY_LABELS: Record<AnnouncementPriority, string> = {
  critical: "Critical",
  warning: "Warning",
  normal: "Normal",
};

export const PAYROLL_STATUS_LABELS: Record<PayrollStatus, string> = {
  draft: "Draft",
  published: "Published",
  paid: "Paid",
};

export const WORK_MODE_LABELS: Record<WorkMode, string> = {
  WFO: "WFO",
  WFH: "WFH",
  Dinas: "Field Duty",
};

export const CONSULTATION_MODE_LABELS: Record<ConsultationMode, string> = {
  curhat: "Safe Talk / Counseling",
  administrative: "Administrative & Policy",
  workplace_issue: "Workplace / Team Issue",
  career: "Career & Development",
  other: "Other",
};

export const CONSULTATION_STATUS_LABELS: Record<ConsultationStatus, string> = {
  open: "Open",
  scheduled: "Scheduled",
  in_review: "In Review",
  resolved: "Resolved",
  closed: "Closed",
};

export const MEETING_CHANNEL_LABELS: Record<MeetingChannel, string> = {
  in_person: "In-Person (HR Office)",
  online_call: "Online Video / Voice Call",
  online_chat: "Private Online Chat",
};

export function formatRupiah(amount: number | null | undefined): string {
  const value = Number(amount || 0);
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatMonthLabelID(yyyyMm: string): string {
  const [y, m] = yyyyMm.split("-").map(Number);
  if (!y || !m) return yyyyMm;
  const d = new Date(Date.UTC(y, m - 1, 15));
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}
