import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { handlePrismaError } from "@/lib/prisma-error";
import {
  forbiddenResponse,
  hasMinRole,
  unauthorizedResponse,
} from "@/lib/rbac";

function sanitizeFileName(name: string): string {
  return path.basename(name).replace(/[^a-zA-Z0-9._-]/g, "_") || "receipt";
}

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return unauthorizedResponse();
  }
  if (!hasMinRole(session.roleId, 4)) {
    return forbiddenResponse("Guest accounts cannot view receipts.");
  }

  try {
    const { id } = params;
    const claim = await prisma.claimItem.findUnique({
      where: { id },
      include: {
        attachments: true,
        claimReport: {
          include: { user: true },
        },
      },
    });

    if (!claim) {
      return NextResponse.json(
        {
          success: false,
          error: "Not Found",
          message: "Claim item not found.",
        },
        { status: 404 }
      );
    }

    const ownerEmail = (claim.claimReport?.user?.email || "").toLowerCase();
    if (
      session.roleId >= 4 &&
      ownerEmail !== session.email.toLowerCase()
    ) {
      return forbiddenResponse(
        "Not authorized to view another employee's receipt."
      );
    }

    if (!claim.attachments || claim.attachments.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Not Found",
          message: "No receipt attachment found for this claim.",
        },
        { status: 404 }
      );
    }

    const { searchParams } = request.nextUrl;
    const attachmentId = searchParams.get("attachmentId");
    const rawIndex = searchParams.get("index");
    const index = rawIndex ? Math.max(0, Number(rawIndex) || 0) : 0;

    const attachment = attachmentId
      ? claim.attachments.find((a) => a.id === attachmentId)
      : claim.attachments[index] || claim.attachments[0];

    if (!attachment) {
      return NextResponse.json(
        {
          success: false,
          error: "Not Found",
          message: "Requested receipt attachment not found.",
        },
        { status: 404 }
      );
    }

    const format = searchParams.get("format")?.toLowerCase();
    if (format === "json") {
      return NextResponse.json({
        success: true,
        data: {
          id: attachment.id,
          fileName: attachment.fileName,
          fileType: attachment.fileType,
          fileSize: attachment.fileSize,
          dataUrl: attachment.fileUrl,
        },
      });
    }

    const safeName = sanitizeFileName(attachment.fileName);

    // 1. Stored Base64 data URL (Neon DB)
    if (attachment.fileUrl.startsWith("data:")) {
      const commaIdx = attachment.fileUrl.indexOf(",");
      if (commaIdx === -1) {
        return NextResponse.json(
          {
            success: false,
            error: "Corrupt Attachment",
            message: "Stored receipt data is malformed.",
          },
          { status: 500 }
        );
      }
      const header = attachment.fileUrl.slice(0, commaIdx);
      const base64Data = attachment.fileUrl.slice(commaIdx + 1);
      const mimeMatch = header.match(/^data:([^;]+)/i);
      const contentType =
        mimeMatch?.[1] || attachment.fileType || "application/octet-stream";
      const buffer = Buffer.from(base64Data, "base64");

      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Content-Disposition": `inline; filename="${safeName}"`,
          "Cache-Control": "private, max-age=3600",
        },
      });
    }

    // 2. Legacy local /uploads/<file> fallback (local dev)
    if (attachment.fileUrl.startsWith("/uploads/")) {
      const filePath = path.join(
        process.cwd(),
        "public",
        "uploads",
        path.basename(attachment.fileUrl)
      );
      try {
        const buffer = await fs.readFile(filePath);
        return new NextResponse(new Uint8Array(buffer), {
          status: 200,
          headers: {
            "Content-Type": attachment.fileType || "application/octet-stream",
            "Content-Disposition": `inline; filename="${safeName}"`,
            "Cache-Control": "private, max-age=3600",
          },
        });
      } catch {
        return NextResponse.json(
          {
            success: false,
            error: "Not Found",
            message: "Legacy local receipt file is not present on this server.",
          },
          { status: 404 }
        );
      }
    }

    // 3. External HTTPS URL redirect
    if (/^https?:\/\//i.test(attachment.fileUrl)) {
      return NextResponse.redirect(attachment.fileUrl);
    }

    return NextResponse.json(
      {
        success: false,
        error: "Not Found",
        message: "Receipt file could not be resolved.",
      },
      { status: 404 }
    );
  } catch (error: unknown) {
    return handlePrismaError(error);
  }
}
