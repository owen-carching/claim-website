import { ClaimItem, KpiSummary } from "./types";

/**
 * Computes dashboard KPI totals from claim items.
 * Rejected claims are excluded from totalClaimAmount so they do not add to Total Claimed.
 */
export function computeKpis(claims: ClaimItem[]): KpiSummary {
  const totalClaimAmount = claims.reduce(
    (acc, c) => acc + (c.status === "REJECTED" ? 0 : c.amount || 0),
    0
  );
  const totalMileageKm = claims.reduce(
    (acc, c) => acc + (c.distanceKm || 0),
    0
  );
  const totalSubmissions = claims.length;
  const pendingCount = claims.filter((c) => c.status === "SUBMITTED").length;
  const approvedCount = claims.filter((c) => c.status === "APPROVED").length;

  return {
    totalClaimAmount: Math.round(totalClaimAmount * 100) / 100,
    totalMileageKm: Math.round(totalMileageKm * 10) / 10,
    totalSubmissions,
    pendingCount,
    approvedCount,
  };
}
