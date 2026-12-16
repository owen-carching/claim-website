import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { DIRECTORY_ACCOUNTS } from "@/lib/accounts";
import { handlePrismaError } from "@/lib/prisma-error";
import {
  Attachment,
  ClaimCategory,
  ClaimItem,
  ClaimStatus,
  KpiSummary,
} from "@/lib/types";
import {
  ClaimCategory as PrismaClaimCategory,
  Role as PrismaRole,
} from "@prisma/client";

const DEFAULT_KM_RATE = Number(process.env.NEXT_PUBLIC_DEFAULT_KM_RATE) || 0.6;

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

export async function GET(request: NextRequest) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  try {
    const isReviewer =
      session.role === "MANAGER" || session.role === "FINANCE";

    const items = await prisma.claimItem.findMany({
      where: isReviewer
        ? undefined
        : {
            claimReport: {
              user: {
                email: session.email.toLowerCase(),
              },
            },
          },
      include: {
        attachments: true,
        claimReport: {
          include: {
            user: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    const claims: ClaimItem[] = items.map((item) => {
      const itemEmail = (
        item.claimReport?.user?.email || session.email
      ).toLowerCase();
      const preset = DIRECTORY_ACCOUNTS.find(
        (a) => a.email.toLowerCase() === itemEmail
      );

      return {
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
        status: (item.claimReport?.status as ClaimStatus) || "DRAFT",
        userName: item.claimReport?.user?.name || session.name,
        userEmail: itemEmail,
        userBankName:
          item.claimReport?.user?.bankName ?? preset?.bankName ?? null,
        userBankAccountNumber:
          item.claimReport?.user?.bankAccountNumber ??
          preset?.bankAccountNumber ??
          null,
        userBankAccountHolder:
          item.claimReport?.user?.bankAccountHolder ??
          preset?.bankAccountHolder ??
          null,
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
        updatedAt: item.updatedAt.toISOString(),
      };
    });

    const kpis = computeKpis(claims);

    return NextResponse.json({
      success: true,
      claims,
      kpis,
    });
  } catch (error: unknown) {
    return handlePrismaError(error);
  }
}

export async function POST(request: NextRequest) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const {
      category,
      title,
      date,
      originName,
      destName,
      distanceKm,
      ratePerKm,
      isRoundTrip,
      amount,
      notes,
      attachments = [],
    } = body;

    if (!category || !title || !date) {
      return NextResponse.json(
        { error: "Category, title, and date are required fields." },
        { status: 400 }
      );
    }

    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) {
      return NextResponse.json(
        { error: "Please provide a valid expense date." },
        { status: 400 }
      );
    }

    let verifiedAmount = Number(amount) || 0;

    if (category === "MILEAGE") {
      const dist = Number(distanceKm) || 0;
      const rate = Number(ratePerKm) || DEFAULT_KM_RATE;
      if (dist <= 0) {
        return NextResponse.json(
          { error: "Valid distance is required for mileage claims." },
          { status: 400 }
        );
      }
      verifiedAmount = Math.round(dist * rate * 100) / 100;
    }

    if (verifiedAmount <= 0) {
      return NextResponse.json(
        { error: "Claim amount must be greater than RM 0.00." },
        { status: 400 }
      );
    }

    // 1. Upsert the currently authenticated user in PostgreSQL
    const user = await prisma.user.upsert({
      where: { email: session.email.toLowerCase() },
      update: {
        name: session.name,
        role: session.role as PrismaRole,
      },
      create: {
        name: session.name,
        email: session.email.toLowerCase(),
        role: session.role as PrismaRole,
        bankName: session.bankName ?? null,
        bankAccountNumber: session.bankAccountNumber ?? null,
        bankAccountHolder: session.bankAccountHolder ?? null,
      },
    });

    // 2. Create a dedicated ClaimReport for independent status tracking
    const report = await prisma.claimReport.create({
      data: {
        userId: user.id,
        title: title.trim(),
        status: "SUBMITTED",
        totalAmount: verifiedAmount,
      },
    });

    // 3. Persist ClaimItem under this user's report
    const created = await prisma.claimItem.create({
      data: {
        claimReportId: report.id,
        category: category as PrismaClaimCategory,
        title: title.trim(),
        date: parsedDate,
        originName: originName ? originName.trim() : null,
        destName: destName ? destName.trim() : null,
        distanceKm: distanceKm ? Number(distanceKm) : null,
        ratePerKm: ratePerKm ? Number(ratePerKm) : DEFAULT_KM_RATE,
        isRoundTrip: Boolean(isRoundTrip),
        amount: verifiedAmount,
        notes: notes ? notes.trim() : null,
        attachments: {
          create: (attachments || []).map((att: Attachment) => ({
            fileName: att.fileName,
            fileUrl: att.fileUrl,
            fileType: att.fileType,
            fileSize: att.fileSize,
          })),
        },
      },
      include: {
        attachments: true,
        claimReport: {
          include: { user: true },
        },
      },
    });

    const formattedClaim: ClaimItem = {
      id: created.id,
      claimReportId: created.claimReportId,
      category: created.category as ClaimCategory,
      title: created.title,
      date: created.date.toISOString().split("T")[0],
      originName: created.originName,
      destName: created.destName,
      distanceKm: created.distanceKm,
      ratePerKm: created.ratePerKm,
      isRoundTrip: created.isRoundTrip,
      amount: created.amount,
      notes: created.notes,
      status: (created.claimReport?.status as ClaimStatus) || "SUBMITTED",
      userName: created.claimReport?.user?.name || session.name,
      userEmail: created.claimReport?.user?.email || session.email,
      userBankName: created.claimReport?.user?.bankName ?? null,
      userBankAccountNumber: created.claimReport?.user?.bankAccountNumber ?? null,
      userBankAccountHolder: created.claimReport?.user?.bankAccountHolder ?? null,
      attachments: created.attachments.map((a) => ({
        id: a.id,
        claimItemId: a.claimItemId,
        fileName: a.fileName,
        fileUrl: a.fileUrl,
        fileType: a.fileType,
        fileSize: a.fileSize,
        createdAt: a.createdAt.toISOString(),
      })),
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };

    const isReviewer =
      session.role === "MANAGER" || session.role === "FINANCE";
    const allItems = await prisma.claimItem.findMany({
      where: isReviewer
        ? undefined
        : { claimReport: { user: { email: session.email } } },
      include: { claimReport: true },
    });
    const mappedClaims: ClaimItem[] = allItems.map((item) => ({
      id: item.id,
      claimReportId: item.claimReportId,
      category: item.category as ClaimCategory,
      title: item.title,
      date: item.date.toISOString().split("T")[0],
      amount: item.amount,
      distanceKm: item.distanceKm,
      status: (item.claimReport?.status as ClaimStatus) || "DRAFT",
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    }));
    const kpis = computeKpis(mappedClaims);

    return NextResponse.json(
      {
        success: true,
        claim: formattedClaim,
        kpis,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    return handlePrismaError(error);
  }
}
