export type UserRole = "employee" | "hrd";

export type WorkMode = "WFO" | "WFH" | "Dinas";

export type RequestType =
  | "cuti"
  | "sakit"
  | "izin_pulang_cepat"
  | "izin_datang_terlambat"
  | "lembur"
  | "koreksi_absensi";

export type RequestStatus = "pending" | "approved" | "rejected" | "cancelled";

export type AnnouncementCategory = "info" | "penting" | "acara";

export interface UserProfile {
  id: number;
  employee_code: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  position: string;
  annual_leave_quota: number;
  annual_leave_used: number;
  is_active: boolean;
  created_at: string;
}

export interface AttendanceRecord {
  id: number;
  user_id: number;
  employee_name?: string;
  employee_code?: string;
  department?: string;
  position?: string;
  work_date: string;
  clock_in_at: string | null;
  clock_in_lat: number | null;
  clock_in_lng: number | null;
  clock_in_address: string | null;
  clock_in_distance_m: number | null;
  clock_in_photo: string | null;
  clock_in_status: "on_time" | "late" | null;
  clock_in_note: string | null;
  clock_out_at: string | null;
  clock_out_lat: number | null;
  clock_out_lng: number | null;
  clock_out_address: string | null;
  clock_out_distance_m: number | null;
  clock_out_photo: string | null;
  clock_out_status: "normal" | "early_leave" | "overtime" | null;
  clock_out_note: string | null;
  work_mode: WorkMode;
  created_at: string;
}

export interface HrRequestRecord {
  id: number;
  user_id: number;
  employee_name?: string;
  employee_code?: string;
  department?: string;
  position?: string;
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
  status: RequestStatus;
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
  is_pinned: boolean;
  created_by: number | null;
  author_name?: string | null;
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
  cuti: "Pengajuan Cuti",
  sakit: "Pengajuan Sakit",
  izin_pulang_cepat: "Izin Pulang Cepat",
  izin_datang_terlambat: "Izin Datang Terlambat",
  lembur: "Pengajuan Lembur",
  koreksi_absensi: "Koreksi Absensi",
};

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  pending: "Menunggu Persetujuan",
  approved: "Disetujui",
  rejected: "Ditolak",
  cancelled: "Dibatalkan",
};

export const ANNOUNCEMENT_CATEGORY_LABELS: Record<AnnouncementCategory, string> = {
  info: "Informasi",
  penting: "Penting",
  acara: "Agenda / Acara",
};
