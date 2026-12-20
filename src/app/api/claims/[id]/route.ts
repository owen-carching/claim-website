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
  getDefaultMileageRate,
  resolveCategoryInput,
} from "@/lib/claims-service";
import { Attachment } from "@/lib/types";

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return unauthorizedResponse();
  }
  if (!hasMinRole(session.roleId, 4)) {
    return forbiddenResponse("Guest accounts cannot edit claims.");
  }

  try {
    const { id } = params;
    const body = await request.json();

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

    const ownerEmail = (existing.claimReport?.user?.email || "").toLowerCase();
    const isOwner = ownerEmail === session.email.toLowerCase();
    const isManagerOrAbove = hasMinRole(session.roleId, 3);

    if (!isOwner && !isManagerOrAbove) {
      return forbiddenResponse("Not authorized to edit another employee's claim.");
    }

    const currentStatus = existing.claimReport.status;
    if (currentStatus !== "SUBMITTED" && currentStatus !== "REJECTED") {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid State",
          message:
            "Only claims in Submitted or Rejected status can be edited.",
        },
        { status: 400 }
      );
    }

    let nextCategory = existing.category;
    let nextCategoryId = existing.categoryId;
    let isMileageClaim = existing.categoryRef
      ? existing.categoryRef.isMileage
      : existing.category === "MILEAGE";

    if (body.categoryId !== undefined || body.category !== undefined) {
      const resolved = await resolveCategoryInput({
        categoryId: body.categoryId,
        category: body.category,
      });
      if (body.categoryId && !resolved.categoryRecord) {
        return NextResponse.json(
          {
            success: false,
            error: "Invalid Category",
            message: "The specified expense category does not exist.",
          },
          { status: 400 }
        );
      }
      if (resolved.categoryRecord && !resolved.categoryRecord.isActive) {
        return NextResponse.json(
          {
            success: false,
            error: "Inactive Category",
            message: "Cannot switch to an inactive expense category.",
          },
          { status: 400 }
        );
      }
      nextCategory = resolved.prismaCategory;
      nextCategoryId = resolved.categoryRecord?.id ?? null;
      isMileageClaim = resolved.categoryRecord
        ? resolved.categoryRecord.isMileage
        : resolved.prismaCategory === "MILEAGE";
    }

    const nextTitle =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim()
        : existing.title;

    let nextDate = existing.date;
    if (body.date !== undefined) {
      const parsed = new Date(body.date);
      if (isNaN(parsed.getTime())) {
        return NextResponse.json(
          {
            success: false,
            error: "Validation Error",
            message: "Please provide a valid expense date.",
          },
          { status: 400 }
        );
      }
      nextDate = parsed;
    }

    const nextDistanceKm =
      body.distanceKm !== undefined
        ? body.distanceKm === null
          ? null
          : Number(body.distanceKm)
        : existing.distanceKm;
    const nextRatePerKm =
      body.ratePerKm !== undefined && Number(body.ratePerKm) > 0
        ? Number(body.ratePerKm)
        : existing.ratePerKm || (await getDefaultMileageRate());

    let nextAmount =
      body.amount !== undefined ? Number(body.amount) : existing.amount;
    if (isMileageClaim) {
      const dist = Number(nextDistanceKm) || 0;
      if (dist <= 0) {
        return NextResponse.json(
          {
            success: false,
            error: "Validation Error",
            message: "Valid distance is required for mileage claims.",
          },
          { status: 400 }
        );
      }
      nextAmount = Math.round(dist * nextRatePerKm * 100) / 100;
    }

    if (!nextAmount || nextAmount <= 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation Error",
          message: "Claim amount must be greater than RM 0.00.",
        },
        { status: 400 }
      );
    }

    const nextOriginName =
      body.originName !== undefined
        ? body.originName
          ? String(body.originName).trim()
          : null
        : existing.originName;
    const nextDestName =
      body.destName !== undefined
        ? body.destName
          ? String(body.destName).trim()
          : null
        : existing.destName;
    const nextIsRoundTrip =
      body.isRoundTrip !== undefined
        ? Boolean(body.isRoundTrip)
        : existing.isRoundTrip;
    const nextNotes =
      body.notes !== undefined
        ? body.notes
          ? String(body.notes).trim()
          : null
        : existing.notes;

    const shouldResubmit =
      currentStatus === "REJECTED" || body.resubmit === true;

    await prisma.claimReport.update({
      where: { id: existing.claimReportId },
      data: {
        title: nextTitle,
        totalAmount: nextAmount,
        ...(shouldResubmit
          ? {
              status: "SUBMITTED",
              previousRejectionReason:
                existing.claimReport.rejectionReason ??
                existing.claimReport.previousRejectionReason ??
                null,
              rejectionReason: null,
              resubmitted: true,
              reviewedBy: null,
              reviewedAt: null,
            }
          : {}),
      },
    });

    if (Array.isArray(body.attachments)) {
      await prisma.attachment.deleteMany({
        where: { claimItemId: id },
      });
    }

    const updated = await prisma.claimItem.update({
      where: { id },
      data: {
        category: nextCategory,
        categoryId: nextCategoryId,
        title: nextTitle,
        date: nextDate,
        originName: nextOriginName,
        destName: nextDestName,
        distanceKm: nextDistanceKm,
        ratePerKm: nextRatePerKm,
        isRoundTrip: nextIsRoundTrip,
        amount: nextAmount,
        notes: nextNotes,
        ...(Array.isArray(body.attachments)
          ? {
              attachments: {
                create: (body.attachments as Attachment[]).map((att) => ({
                  fileName: att.fileName,
                  fileUrl: att.fileUrl,
                  fileType: att.fileType,
                  fileSize: att.fileSize,
                })),
              },
            }
          : {}),
      },
      include: {
        attachments: true,
        categoryRef: true,
        claimReport: {
          include: { user: true },
        },
      },
    });

    const formattedClaim = formatClaimItem(updated, session);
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

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return unauthorizedResponse();
  }
  if (!hasMinRole(session.roleId, 4)) {
    return forbiddenResponse("Guest accounts cannot delete claims.");
  }

  try {
    const { id } = params;

    const existing = await prisma.claimItem.findUnique({
      where: { id },
      include: { claimReport: { include: { user: true } } },
    });

    if (!existing) {
      return NextResponse.json(
        {
          success: false,
          error: "Not Found",
          message: "Claim item not found.",
        },
        { status: 404 }
      );
    }

    const isAdminOrFounder = hasMinRole(session.roleId, 2);
    const isOwner =
      existing.claimReport?.user?.email.toLowerCase() ===
      session.email.toLowerCase();

    if (!isAdminOrFounder) {
      if (!isOwner) {
        return forbiddenResponse(
          "Not authorized to delete another employee's claim."
        );
      }
      if (existing.claimReport.status !== "SUBMITTED") {
        return forbiddenResponse(
          "Employees can only delete claims that are still in Submitted status."
        );
      }
    }

    await prisma.claimReport.delete({
      where: { id: existing.claimReportId },
    });

    const allClaims = await fetchClaimsForSession(session);
    const kpis = computeKpis(allClaims);

    return NextResponse.json({
      success: true,
      message: "Claim deleted successfully",
      kpis,
    });
  } catch (error: unknown) {
    return handlePrismaError(error);
  }
}
