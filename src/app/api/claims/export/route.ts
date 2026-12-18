import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { handlePrismaError } from "@/lib/prisma-error";
import { fetchClaimsForSession } from "@/lib/claims-service";
import {
  forbiddenResponse,
  hasMinRole,
  unauthorizedResponse,
} from "@/lib/rbac";

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  return `"${str.replace(/"/g, '""')}"`;
}

export async function GET(request: NextRequest) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return unauthorizedResponse();
  }
  if (!hasMinRole(session.roleId, 3)) {
    return forbiddenResponse(
      "Only Manager, Administrator, or Founder accounts (roleId <= 3) can export claims CSV."
    );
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

    const headers = [
      "Date",
      "Employee",
      "Email",
      "Bank Name",
      "Bank Account",
      "Account Holder",
      "Category",
      "Description",
      "Origin",
      "Destination",
      "Distance (KM)",
      "Round Trip",
      "Amount (RM)",
      "Status",
      "Reason",
      "Rejection Reason",
      "Reviewed By",
      "Reviewed At",
    ];

    const rows = claims.map((c) => [
      escapeCsvCell(c.date),
      escapeCsvCell(c.userName),
      escapeCsvCell(c.userEmail),
      escapeCsvCell(c.userBankName),
      escapeCsvCell(c.userBankAccountNumber),
      escapeCsvCell(c.userBankAccountHolder),
      escapeCsvCell(c.categoryName || c.category),
      escapeCsvCell(c.title),
      escapeCsvCell(c.originName),
      escapeCsvCell(c.destName),
      escapeCsvCell(c.distanceKm ?? ""),
      escapeCsvCell(c.isRoundTrip ? "Yes" : "No"),
      escapeCsvCell(c.amount.toFixed(2)),
      escapeCsvCell(c.statusLabel || c.status),
      escapeCsvCell(c.notes),
      escapeCsvCell(c.rejectionReason),
      escapeCsvCell(c.reviewedBy),
      escapeCsvCell(c.reviewedAt),
    ]);

    const csv = [headers.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join(
      "\n"
    );
    const filenameDate = new Date().toISOString().split("T")[0];

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="expense-claims-${filenameDate}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error: unknown) {
    return handlePrismaError(error);
  }
}
