import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { handlePrismaError } from "@/lib/prisma-error";
import { formatExpenseCategory } from "@/lib/claims-service";
import {
  forbiddenResponse,
  hasMinRole,
  unauthorizedResponse,
} from "@/lib/rbac";

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return unauthorizedResponse();
  }
  if (!hasMinRole(session.roleId, 3)) {
    return forbiddenResponse(
      "Only Manager, Administrator, or Founder accounts (roleId <= 3) can update categories."
    );
  }

  try {
    const { id } = params;
    const existing = await prisma.expenseCategory.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json(
        {
          success: false,
          error: "Not Found",
          message: "Expense category not found.",
        },
        { status: 404 }
      );
    }

    const body = await request.json();
    const updated = await prisma.expenseCategory.update({
      where: { id },
      data: {
        ...(typeof body.name === "string" && body.name.trim()
          ? { name: body.name.trim() }
          : {}),
        ...(body.description !== undefined
          ? {
              description:
                typeof body.description === "string"
                  ? body.description.trim() || null
                  : null,
            }
          : {}),
        ...(body.isMileage !== undefined
          ? { isMileage: Boolean(body.isMileage) }
          : {}),
        ...(body.isActive !== undefined
          ? { isActive: Boolean(body.isActive) }
          : {}),
        ...(body.sortOrder !== undefined
          ? { sortOrder: Number(body.sortOrder) || 0 }
          : {}),
      },
    });

    const formatted = formatExpenseCategory(updated);
    return NextResponse.json({
      success: true,
      data: formatted,
      category: formatted,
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
  if (!hasMinRole(session.roleId, 3)) {
    return forbiddenResponse(
      "Only Manager, Administrator, or Founder accounts (roleId <= 3) can deactivate categories."
    );
  }

  try {
    const { id } = params;
    const existing = await prisma.expenseCategory.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json(
        {
          success: false,
          error: "Not Found",
          message: "Expense category not found.",
        },
        { status: 404 }
      );
    }

    const permanent =
      request.nextUrl.searchParams.get("permanent")?.toLowerCase() === "true";

    if (permanent) {
      await prisma.expenseCategory.delete({
        where: { id },
      });

      return NextResponse.json({
        success: true,
        message: "Category permanently deleted",
        deletedId: id,
      });
    }

    const deactivated = await prisma.expenseCategory.update({
      where: { id },
      data: { isActive: false },
    });

    const formatted = formatExpenseCategory(deactivated);
    return NextResponse.json({
      success: true,
      message: "Category deactivated",
      data: formatted,
      category: formatted,
    });
  } catch (error: unknown) {
    return handlePrismaError(error);
  }
}
