import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { handlePrismaError } from "@/lib/prisma-error";
import { computeKpis } from "@/lib/kpis";
import {
  forbiddenResponse,
  hasMinRole,
  parseRoleId,
  roleIdToLegacyRole,
  unauthorizedResponse,
} from "@/lib/rbac";
import {
  fetchClaimsForSession,
  formatClaimItem,
  resolveCategoryInput,
} from "@/lib/claims-service";
import { Attachment } from "@/lib/types";
import { Role as PrismaRole } from "@prisma/client";

const DEFAULT_KM_RATE = Number(process.env.NEXT_PUBLIC_DEFAULT_KM_RATE) || 0.6;

export async function GET(request: NextRequest) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return unauthorizedResponse();
  }
  if (!hasMinRole(session.roleId, 4)) {
    return forbiddenResponse("Guest accounts cannot access expense claims.");
  }

  try {
    const { searchParams } = request.nextUrl;
    const claims = await fetchClaimsForSession(session, {
      status: searchParams.get("status"),
      categoryId:
        searchParams.get("categoryId") || searchParams.get("category"),
      workerEmail: searchParams.get("workerEmail"),
      userId: searchParams.get("userId"),
      search: searchParams.get("search"),
    });

    const kpis = computeKpis(claims);

    return NextResponse.json({
      success: true,
      data: claims,
      claims,
      kpis,
      summary: kpis,
    });
  } catch (error: unknown) {
    return handlePrismaError(error);
  }
}

export async function POST(request: NextRequest) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return unauthorizedResponse();
  }
  if (!hasMinRole(session.roleId, 4)) {
    return forbiddenResponse("Guest accounts cannot submit expense claims.");
  }

  try {
    const body = await request.json();
    const {
      category,
      categoryId,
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
      userEmail,
      userName,
      roleId: bodyRoleId,
      role: bodyRole,
    } = body;

    if ((!category && !categoryId) || !title || !date) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation Error",
          message: "Category, title, and date are required fields.",
        },
        { status: 400 }
      );
    }

    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation Error",
          message: "Please provide a valid expense date.",
        },
        { status: 400 }
      );
    }

    const { categoryRecord, prismaCategory } = await resolveCategoryInput({
      categoryId,
      category,
    });

    if (categoryId && !categoryRecord) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid Category",
          message: "The specified expense category does not exist.",
        },
        { status: 400 }
      );
    }

    if (categoryRecord && !categoryRecord.isActive) {
      return NextResponse.json(
        {
          success: false,
          error: "Inactive Category",
          message:
            "This expense category is inactive and cannot be used for new claims.",
        },
        { status: 400 }
      );
    }

    const isMileageClaim = categoryRecord
      ? categoryRecord.isMileage
      : prismaCategory === "MILEAGE";

    let verifiedAmount = Number(amount) || 0;
    if (isMileageClaim) {
      const dist = Number(distanceKm) || 0;
      const rate = Number(ratePerKm) || DEFAULT_KM_RATE;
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
      verifiedAmount = Math.round(dist * rate * 100) / 100;
    }

    if (verifiedAmount <= 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation Error",
          message: "Claim amount must be greater than RM 0.00.",
        },
        { status: 400 }
      );
    }

    // Determine target user identity (session headers take precedence; body allowed for service callers)
    const isServiceFallback =
      session.email === "friday-integration@company.com.my" &&
      typeof userEmail === "string" &&
      userEmail.trim().length > 0;
    const ownerEmail = (
      isServiceFallback ? userEmail : session.email
    )
      .trim()
      .toLowerCase();
    const ownerName = (
      isServiceFallback && typeof userName === "string" && userName.trim()
        ? userName
        : session.name
    ).trim();
    const ownerRoleId = isServiceFallback
      ? parseRoleId(bodyRoleId, bodyRole)
      : session.roleId;

    if (!hasMinRole(ownerRoleId, 4)) {
      return forbiddenResponse("Guest accounts cannot submit expense claims.");
    }
    const ownerLegacyRole = roleIdToLegacyRole(ownerRoleId);

    // 1. Upsert user in PostgreSQL
    const user = await prisma.user.upsert({
      where: { email: ownerEmail },
      update: {
        name: ownerName,
        role: ownerLegacyRole as PrismaRole,
      },
      create: {
        name: ownerName,
        email: ownerEmail,
        role: ownerLegacyRole as PrismaRole,
        bankName: session.bankName ?? null,
        bankAccountNumber: session.bankAccountNumber ?? null,
        bankAccountHolder: session.bankAccountHolder ?? null,
      },
    });

    // 2. Create ClaimReport
    const report = await prisma.claimReport.create({
      data: {
        userId: user.id,
        title: String(title).trim(),
        status: "SUBMITTED",
        totalAmount: verifiedAmount,
      },
    });

    // 3. Create ClaimItem
    const created = await prisma.claimItem.create({
      data: {
        claimReportId: report.id,
        category: prismaCategory,
        categoryId: categoryRecord?.id ?? null,
        title: String(title).trim(),
        date: parsedDate,
        originName: originName ? String(originName).trim() : null,
        destName: destName ? String(destName).trim() : null,
        distanceKm: distanceKm ? Number(distanceKm) : null,
        ratePerKm: ratePerKm ? Number(ratePerKm) : DEFAULT_KM_RATE,
        isRoundTrip: Boolean(isRoundTrip),
        amount: verifiedAmount,
        notes: notes ? String(notes).trim() : null,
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
        categoryRef: true,
        claimReport: {
          include: { user: true },
        },
      },
    });

    const formattedClaim = formatClaimItem(created, session);
    const allClaims = await fetchClaimsForSession(session);
    const kpis = computeKpis(allClaims);

    return NextResponse.json(
      {
        success: true,
        data: formattedClaim,
        claim: formattedClaim,
        kpis,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    return handlePrismaError(error);
  }
}
