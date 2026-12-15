import { NextRequest, NextResponse } from "next/server";
import { getStorageAdapter } from "@/lib/storage";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB limit

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { error: "No file provided in form data" },
        { status: 400 }
      );
    }

    const fileExt = file.name.split(".").pop()?.toLowerCase() || "";
    const isPdf = file.type === "application/pdf" || fileExt === "pdf";
    const isImage =
      ["image/jpeg", "image/jpg", "image/png"].includes(file.type) ||
      ["jpg", "jpeg", "png"].includes(fileExt);

    if (!isPdf && !isImage) {
      return NextResponse.json(
        {
          error: "Invalid file type. Only JPG, PNG, and PDF documents are allowed.",
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "File exceeds maximum allowed size of 5 MB." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const detectedMimeType = isPdf
      ? "application/pdf"
      : file.type || `image/${fileExt === "jpg" ? "jpeg" : fileExt}`;

    const storage = getStorageAdapter();
    const stored = await storage.uploadFile(buffer, file.name, detectedMimeType);

    return NextResponse.json({
      success: true,
      file: stored,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Upload error:", error);
    return NextResponse.json(
      { error: "File upload failed", details: message },
      { status: 500 }
    );
  }
}

