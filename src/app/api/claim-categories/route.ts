import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { handlePrismaError } from "@/lib/prisma-error";
import {
  ensureDefaultCategories,
  formatExpenseCategory,
  slugifyCategoryCode,
} from "@/lib/claims-service";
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
    return forbiddenResponse("Guest accounts cannot view expense categories.");
  }

  try {
    await ensureDefaultCategories();

    const includeInactiveRequested =
      request.nextUrl.searchParams.get("includeInactive")?.toLowerCase() ===
      "true";
    const canViewInactive =
      includeInactiveRequested && hasMinRole(session.roleId, 3);

    const rows = await prisma.expenseCategory.findMany({
      where: canViewInactive ? undefined : { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });

    const categories = rows.map(formatExpenseCategory);

    return NextResponse.json({
      success: true,
      data: categories,
      categories,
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
  if (!hasMinRole(session.roleId, 3)) {
    return forbiddenResponse(
      "Only Manager, Administrator, or Founder accounts (roleId <= 3) can create categories."
    );
  }

  try {
    await ensureDefaultCategories();

    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation Error",
          message: "Category name is required.",
        },
        { status: 400 }
      );
    }

    const rawCode =
      typeof body.code === "string" && body.code.trim()
        ? body.code
        : name;
    const code = slugifyCategoryCode(rawCode);
    if (!code) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation Error",
          message: "Category code must contain alphanumeric characters.",
        },
        { status: 400 }
      );
    }

    const existing = await prisma.expenseCategory.findUnique({
      where: { code },
    });

    if (existing) {
      if (existing.isActive) {
        return NextResponse.json(
          {
            success: false,
            error: "Conflict",
            message: `Category with code "${code}" already exists.`,
          },
          { status: 409 }
        );
      }

      // Reactivate soft-deleted category
      const reactivated = await prisma.expenseCategory.update({
        where: { id: existing.id },
        data: {
          name,
          description:
            typeof body.description === "string"
              ? body.description.trim() || null
              : existing.description,
          isMileage:
            body.isMileage !== undefined
              ? Boolean(body.isMileage)
              : existing.isMileage,
          sortOrder:
            body.sortOrder !== undefined
              ? Number(body.sortOrder) || 0
              : existing.sortOrder,
          isActive: true,
        },
      });
      const formatted = formatExpenseCategory(reactivated);
      return NextResponse.json(
        {
          success: true,
          data: formatted,
          category: formatted,
        },
        { status: 201 }
      );
    }

    const created = await prisma.expenseCategory.create({
      data: {
        code,
        name,
        description:
          typeof body.description === "string"
            ? body.description.trim() || null
            : null,
        isMileage: Boolean(body.isMileage),
        isActive: true,
        sortOrder:
          body.sortOrder !== undefined ? Number(body.sortOrder) || 10 : 10,
      },
    });

    const formatted = formatExpenseCategory(created);
    return NextResponse.json(
      {
        success: true,
        data: formatted,
        category: formatted,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    return handlePrismaError(error);
  }
}
