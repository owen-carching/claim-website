import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { handlePrismaError } from "@/lib/prisma-error";
import { computeKpis } from "@/lib/kpis";
import { fetchClaimsForSession } from "@/lib/claims-service";
import {
  forbiddenResponse,
  hasMinRole,
  unauthorizedResponse,
} from "@/lib/rbac";

export async function GET(request: NextRequest) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return unauthorizedResponse();
  }
  if (!hasMinRole(session.roleId, 4)) {
    return forbiddenResponse("Guest accounts cannot access claims summary.");
  }

  try {
    const { searchParams } = request.nextUrl;
    const claims = await fetchClaimsForSession(session, {
      workerEmail: searchParams.get("workerEmail"),
      userId: searchParams.get("userId"),
      categoryId:
        searchParams.get("categoryId") || searchParams.get("category"),
      status: searchParams.get("status"),
      search: searchParams.get("search"),
    });

    const summary = computeKpis(claims);

    return NextResponse.json({
      success: true,
      data: {
        totalClaimed: summary.totalClaimed ?? summary.totalClaimAmount,
        pendingCount: summary.pendingCount,
        approvedCount: summary.approvedCount,
        totalMileage: summary.totalMileage ?? summary.totalMileageKm,
        paidCount: summary.paidCount ?? 0,
        rejectedCount: summary.rejectedCount ?? 0,
        totalSubmissions: summary.totalSubmissions,
      },
      summary,
    });
  } catch (error: unknown) {
    return handlePrismaError(error);
  }
}
