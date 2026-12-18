import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { handlePrismaError } from "@/lib/prisma-error";
import {
  forbiddenResponse,
  hasMinRole,
  unauthorizedResponse,
} from "@/lib/rbac";
import { Role as PrismaRole } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return unauthorizedResponse();
  }
  if (!hasMinRole(session.roleId, 4)) {
    return forbiddenResponse("Guest accounts cannot access bank details.");
  }

  try {
    const requestedEmail = request.nextUrl.searchParams
      .get("email")
      ?.trim()
      .toLowerCase();
    const isOtherUser =
      Boolean(requestedEmail) &&
      requestedEmail !== session.email.toLowerCase();

    if (isOtherUser && !hasMinRole(session.roleId, 3)) {
      return forbiddenResponse(
        "Only Manager, Administrator, or Founder accounts can view another employee's bank details."
      );
    }

    const targetEmail = isOtherUser
      ? requestedEmail!
      : session.email.toLowerCase();
    const dbUser = await prisma.user.findUnique({
      where: { email: targetEmail },
    });

    return NextResponse.json({
      success: true,
      data: {
        email: targetEmail,
        name: dbUser?.name || (isOtherUser ? targetEmail : session.name),
        bankName: dbUser?.bankName ?? null,
        bankAccountNumber: dbUser?.bankAccountNumber ?? null,
        bankAccountHolder: dbUser?.bankAccountHolder ?? null,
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
  if (!hasMinRole(session.roleId, 4)) {
    return forbiddenResponse("Guest accounts cannot update bank details.");
  }

  try {
    const body = await request.json();
    const bankName = String(body.bankName || "").trim();
    const bankAccountNumber = String(body.bankAccountNumber || "").trim();
    const requestedEmail =
      typeof body.targetEmail === "string"
        ? body.targetEmail.trim().toLowerCase()
        : "";
    const isEditingOther =
      Boolean(requestedEmail) &&
      requestedEmail !== session.email.toLowerCase();

    if (isEditingOther && !hasMinRole(session.roleId, 3)) {
      return forbiddenResponse(
        "Only Manager, Administrator, or Founder accounts can update another employee's bank details."
      );
    }

    if (!bankName || !bankAccountNumber) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation Error",
          message: "Bank name and account number are required.",
        },
        { status: 400 }
      );
    }

    const targetEmail = isEditingOther
      ? requestedEmail
      : session.email.toLowerCase();
    const targetName =
      isEditingOther &&
      typeof body.targetName === "string" &&
      body.targetName.trim()
        ? body.targetName.trim()
        : session.name;
    const bankAccountHolder = String(
      body.bankAccountHolder || targetName
    ).trim();

    const upserted = await prisma.user.upsert({
      where: { email: targetEmail },
      update: {
        bankName,
        bankAccountNumber,
        bankAccountHolder,
      },
      create: {
        name: targetName,
        email: targetEmail,
        role: (isEditingOther ? "EMPLOYEE" : session.role) as PrismaRole,
        bankName,
        bankAccountNumber,
        bankAccountHolder,
      },
    });

    const resultUser = {
      id: upserted.id,
      name: upserted.name,
      email: upserted.email,
      role: upserted.role,
      bankName: upserted.bankName,
      bankAccountNumber: upserted.bankAccountNumber,
      bankAccountHolder: upserted.bankAccountHolder,
    };

    return NextResponse.json({
      success: true,
      data: resultUser,
      user: resultUser,
    });
  } catch (error: unknown) {
    return handlePrismaError(error);
  }
}
