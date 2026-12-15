import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { handlePrismaError } from "@/lib/prisma-error";
import { ClaimCategory, ClaimItem, ClaimStatus, KpiSummary } from "@/lib/types";
import { ClaimStatus as PrismaClaimStatus } from "@prisma/client";

function computeKpis(claims: ClaimItem[]): KpiSummary {
  const totalClaimAmount = claims.reduce((acc, c) => acc + (c.amount || 0), 0);
  const totalMileageKm = claims.reduce(
    (acc, c) => acc + (c.distanceKm || 0),
    0
  );
  const totalSubmissions = claims.length;
  const pendingCount = claims.filter(
    (c) => c.status === "SUBMITTED" || c.status === "DRAFT"
  ).length;
  const approvedCount = claims.filter((c) => c.status === "APPROVED").length;

  return {
    totalClaimAmount: Math.round(totalClaimAmount * 100) / 100,
    totalMileageKm: Math.round(totalMileageKm * 10) / 10,
    totalSubmissions,
    pendingCount,
    approvedCount,
  };
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  try {
    const { id } = params;
    const body = await request.json();
    const { status } = body;

    const validStatuses: ClaimStatus[] = [
      "DRAFT",
      "SUBMITTED",
      "APPROVED",
      "REJECTED",
    ];

    if (!status || !validStatuses.includes(status)) {
      return NextResponse.json(
        { error: "Invalid claim status provided" },
        { status: 400 }
      );
    }

    const isReviewer =
      session.role === "MANAGER" || session.role === "FINANCE";

    if (!isReviewer && (status === "APPROVED" || status === "REJECTED")) {
      return NextResponse.json(
        { error: "Only Manager or Finance accounts can approve or reject claims." },
        { status: 403 }
      );
    }

    const item = await prisma.claimItem.findUnique({
      where: { id },
      include: {
        claimReport: { include: { user: true } },
        attachments: true,
      },
    });

    if (!item) {
      return NextResponse.json(
        { error: "Claim item not found in database" },
        { status: 404 }
      );
    }

    if (
      !isReviewer &&
      item.claimReport?.user?.email.toLowerCase() !== session.email.toLowerCase()
    ) {
      return NextResponse.json(
        { error: "Not authorized to modify another employee's claim." },
        { status: 403 }
      );
    }

    await prisma.claimReport.update({
      where: { id: item.claimReportId },
      data: { status: status as PrismaClaimStatus },
    });

    const updatedClaim: ClaimItem = {
      id: item.id,
      claimReportId: item.claimReportId,
      category: item.category as ClaimCategory,
      title: item.title,
      date: item.date.toISOString().split("T")[0],
      originName: item.originName,
      destName: item.destName,
      distanceKm: item.distanceKm,
      ratePerKm: item.ratePerKm,
      isRoundTrip: item.isRoundTrip,
      amount: item.amount,
      notes: item.notes,
      status: status as ClaimStatus,
      userName: item.claimReport?.user?.name,
      userEmail: item.claimReport?.user?.email,
      attachments: item.attachments.map((a) => ({
        id: a.id,
        claimItemId: a.claimItemId,
        fileName: a.fileName,
        fileUrl: a.fileUrl,
        fileType: a.fileType,
        fileSize: a.fileSize,
        createdAt: a.createdAt.toISOString(),
      })),
      createdAt: item.createdAt.toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const allItems = await prisma.claimItem.findMany({
      where: isReviewer
        ? undefined
        : { claimReport: { user: { email: session.email } } },
      include: { claimReport: true },
    });
    const mapped: ClaimItem[] = allItems.map((c) => ({
      id: c.id,
      claimReportId: c.claimReportId,
      category: c.category as ClaimCategory,
      title: c.title,
      date: c.date.toISOString().split("T")[0],
      amount: c.amount,
      distanceKm: c.distanceKm,
      status: (c.claimReport?.status as ClaimStatus) || "DRAFT",
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    }));
    const kpis = computeKpis(mapped);

    return NextResponse.json({
      success: true,
      claim: updatedClaim,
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
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  try {
    const { id } = params;
    const isReviewer =
      session.role === "MANAGER" || session.role === "FINANCE";

    const existing = await prisma.claimItem.findUnique({
      where: { id },
      include: { claimReport: { include: { user: true } } },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Claim item not found" },
        { status: 404 }
      );
    }

    if (
      !isReviewer &&
      existing.claimReport?.user?.email.toLowerCase() !==
        session.email.toLowerCase()
    ) {
      return NextResponse.json(
        { error: "Not authorized to delete another employee's claim." },
        { status: 403 }
      );
    }

    await prisma.claimItem.delete({
      where: { id },
    });

    const allItems = await prisma.claimItem.findMany({
      where: isReviewer
        ? undefined
        : { claimReport: { user: { email: session.email } } },
      include: { claimReport: true },
    });
    const mapped: ClaimItem[] = allItems.map((c) => ({
      id: c.id,
      claimReportId: c.claimReportId,
      category: c.category as ClaimCategory,
      title: c.title,
      date: c.date.toISOString().split("T")[0],
      amount: c.amount,
      distanceKm: c.distanceKm,
      status: (c.claimReport?.status as ClaimStatus) || "DRAFT",
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    }));
    const kpis = computeKpis(mapped);

    return NextResponse.json({
      success: true,
      message: "Claim deleted successfully",
      kpis,
    });
  } catch (error: unknown) {
    return handlePrismaError(error);
  }
}
