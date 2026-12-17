export type Role = "EMPLOYEE" | "MANAGER" | "FINANCE";

export type ClaimStatus = "SUBMITTED" | "APPROVED" | "REJECTED";

export type ClaimCategory =
  | "MILEAGE"
  | "PARKING"
  | "TOLL"
  | "MEALS"
  | "LODGING"
  | "OTHER";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  empCode?: string;
  department?: string;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  bankAccountHolder?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Attachment {
  id: string;
  claimItemId: string;
  fileName: string;
  fileUrl: string;
  fileType: string;
  fileSize: number;
  createdAt: string;
}

export interface ClaimItem {
  id: string;
  claimReportId: string;
  category: ClaimCategory;
  title: string;
  date: string;
  originName?: string | null;
  destName?: string | null;
  distanceKm?: number | null;
  ratePerKm?: number | null;
  isRoundTrip?: boolean | null;
  amount: number;
  notes?: string | null;
  attachments?: Attachment[];
  status?: ClaimStatus;
  rejectionReason?: string | null;
  userName?: string;
  userEmail?: string;
  userBankName?: string | null;
  userBankAccountNumber?: string | null;
  userBankAccountHolder?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ClaimReport {
  id: string;
  userId: string;
  user?: User;
  title: string;
  status: ClaimStatus;
  totalAmount: number;
  items: ClaimItem[];
  createdAt: string;
  updatedAt: string;
}

export interface GeocodeResult {
  place_id: number | string;
  display_name: string;
  lat: string;
  lon: string;
  type?: string;
  class?: string;
  address?: {
    road?: string;
    suburb?: string;
    city?: string;
    state?: string;
    country?: string;
  };
}

export interface DistanceCalculationResult {
  success: boolean;
  distanceKm: number;
  oneWayDistanceKm: number;
  isRoundTrip: boolean;
  ratePerKm: number;
  totalAmount: number;
  durationMinutes: number;
  routeSummary?: string;
  error?: string;
}

export interface KpiSummary {
  totalClaimAmount: number;
  totalMileageKm: number;
  totalSubmissions: number;
  pendingCount: number;
  approvedCount: number;
}

