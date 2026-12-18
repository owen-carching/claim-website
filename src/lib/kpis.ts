import { ClaimItem, KpiSummary } from "./types";

/**
 * Computes dashboard KPI totals from claim items.
 * Rejected claims are excluded from totalClaimAmount / totalClaimed and totalMileage.
 */
export function computeKpis(claims: ClaimItem[]): KpiSummary {
  const totalClaimAmount = claims.reduce(
    (acc, c) => acc + (c.status === "REJECTED" ? 0 : c.amount || 0),
    0
  );
  const totalMileageKm = claims.reduce(
    (acc, c) => acc + (c.status === "REJECTED" ? 0 : c.distanceKm || 0),
    0
  );
  const totalSubmissions = claims.length;
  const pendingCount = claims.filter((c) => c.status === "SUBMITTED").length;
  const approvedCount = claims.filter((c) => c.status === "APPROVED").length;
  const paidCount = claims.filter((c) => c.status === "PAID").length;
  const rejectedCount = claims.filter((c) => c.status === "REJECTED").length;

  const roundedAmount = Math.round(totalClaimAmount * 100) / 100;
  const roundedMileage = Math.round(totalMileageKm * 10) / 10;

  return {
    totalClaimAmount: roundedAmount,
    totalClaimed: roundedAmount,
    totalMileageKm: roundedMileage,
    totalMileage: roundedMileage,
    totalSubmissions,
    pendingCount,
    approvedCount,
    paidCount,
    rejectedCount,
  };
}
