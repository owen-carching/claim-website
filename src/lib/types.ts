export type Role = "EMPLOYEE" | "MANAGER" | "FINANCE";

export type FridayRoleId = 1 | 2 | 3 | 4 | 5;

export type ClaimStatus = "SUBMITTED" | "APPROVED" | "REJECTED" | "PAID";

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
  roleId?: FridayRoleId;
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

export interface ExpenseCategoryItem {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  isMileage: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ClaimItem {
  id: string;
  claimReportId: string;
  category: ClaimCategory;
  categoryId?: string | null;
  categoryName?: string;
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
  receiptUrl?: string | null;
  status?: ClaimStatus;
  statusLabel?: string;
  rejectionReason?: string | null;
  previousRejectionReason?: string | null;
  resubmitted?: boolean;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  userId?: string;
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
  totalClaimed?: number;
  totalMileageKm: number;
  totalMileage?: number;
  totalSubmissions: number;
  pendingCount: number;
  approvedCount: number;
  paidCount?: number;
  rejectedCount?: number;
}

