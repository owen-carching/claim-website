import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { handlePrismaError } from "@/lib/prisma-error";
import { computeKpis } from "@/lib/kpis";
import {
  forbiddenResponse,
  hasMinRole,
  unauthorizedResponse,
} from "@/lib/rbac";
import {
  fetchClaimsForSession,
  formatClaimItem,
  normalizeClaimStatus,
} from "@/lib/claims-service";
import { ClaimStatus as PrismaClaimStatus } from "@prisma/client";

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return unauthorizedResponse();
  }
  if (!hasMinRole(session.roleId, 2)) {
    return forbiddenResponse(
      "Only Administrator or Founder accounts (roleId <= 2) can approve, reject, or mark claims as Paid."
    );
  }

  try {
    const { id } = params;
    const body = await request.json();
    const normalizedStatus = normalizeClaimStatus(body.status);

    if (!normalizedStatus) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation Error",
          message:
            "Invalid status. Allowed values: Submitted, Approved, Rejected, Paid.",
        },
        { status: 400 }
      );
    }

    const trimmedReason =
      typeof body.rejectionReason === "string"
        ? body.rejectionReason.trim()
        : "";

    if (normalizedStatus === "REJECTED" && !trimmedReason) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation Error",
          message: "Please provide a rejectionReason when rejecting a claim.",
        },
        { status: 400 }
      );
    }

    const existing = await prisma.claimItem.findUnique({
      where: { id },
      include: {
        claimReport: { include: { user: true } },
        attachments: true,
        categoryRef: true,
      },
    });

    if (!existing) {
      return NextResponse.json(
        {
          success: false,
          error: "Not Found",
          message: "Claim item not found in database.",
        },
        { status: 404 }
      );
    }

    const reviewedAt = normalizedStatus === "SUBMITTED" ? null : new Date();
    const reviewedBy =
      normalizedStatus === "SUBMITTED"
        ? null
        : `${session.name} (${session.email})`;

    await prisma.claimReport.update({
      where: { id: existing.claimReportId },
      data: {
        status: normalizedStatus as PrismaClaimStatus,
        rejectionReason:
          normalizedStatus === "REJECTED" ? trimmedReason : null,
        resubmitted:
          normalizedStatus === "SUBMITTED"
            ? existing.claimReport.resubmitted
            : false,
        reviewedBy,
        reviewedAt,
      },
    });

    const refreshed = await prisma.claimItem.findUniqueOrThrow({
      where: { id },
      include: {
        attachments: true,
        categoryRef: true,
        claimReport: { include: { user: true } },
      },
    });

    const formattedClaim = formatClaimItem(refreshed, session);
    const allClaims = await fetchClaimsForSession(session);
    const kpis = computeKpis(allClaims);

    return NextResponse.json({
      success: true,
      data: formattedClaim,
      claim: formattedClaim,
      kpis,
    });
  } catch (error: unknown) {
    return handlePrismaError(error);
  }
}
