import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { handlePrismaError } from "@/lib/prisma-error";
import { getDefaultMileageRate } from "@/lib/claims-service";
import {
  forbiddenResponse,
  hasMinRole,
  unauthorizedResponse,
} from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return unauthorizedResponse();
  }
  if (!hasMinRole(session.roleId, 4)) {
    return forbiddenResponse("Guest accounts cannot access claims settings.");
  }

  try {
    const defaultMileageRate = await getDefaultMileageRate();
    return NextResponse.json({
      success: true,
      data: {
        defaultMileageRate,
      },
    });
  } catch (error: unknown) {
    return handlePrismaError(error);
  }
}

export async function PATCH(request: NextRequest) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return unauthorizedResponse();
  }
  if (!hasMinRole(session.roleId, 1)) {
    return forbiddenResponse(
      "Only Founder accounts (roleId === 1) can update the global default mileage rate."
    );
  }

  try {
    const body = await request.json();
    const rate = Number(body.defaultMileageRate);

    if (!Number.isFinite(rate) || rate <= 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation Error",
          message: "defaultMileageRate must be a valid number greater than 0.",
        },
        { status: 400 }
      );
    }

    const roundedRate = Math.round(rate * 100) / 100;
    const updated = await prisma.claimsSettings.upsert({
      where: { id: "default" },
      update: { defaultMileageRate: roundedRate },
      create: {
        id: "default",
        defaultMileageRate: roundedRate,
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        defaultMileageRate: updated.defaultMileageRate,
      },
    });
  } catch (error: unknown) {
    return handlePrismaError(error);
  }
}
