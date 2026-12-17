import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

export interface StoredFile {
  id: string;
  fileName: string;
  fileUrl: string;
  fileType: string;
  fileSize: number;
}

export interface StorageAdapter {
  uploadFile(
    fileBuffer: Buffer,
    originalName: string,
    mimeType: string
  ): Promise<StoredFile>;
  deleteFile?(fileUrl: string): Promise<void>;
}

export class LocalStorageAdapter implements StorageAdapter {
  private uploadDir: string;

  constructor() {
    this.uploadDir = path.join(process.cwd(), "public", "uploads");
  }

  private async ensureDir(): Promise<void> {
    try {
      await fs.access(this.uploadDir);
    } catch {
      await fs.mkdir(this.uploadDir, { recursive: true });
    }
  }

  async uploadFile(
    fileBuffer: Buffer,
    originalName: string,
    mimeType: string
  ): Promise<StoredFile> {
    await this.ensureDir();

    const sanitizedBase = path
      .basename(originalName)
      .replace(/[^a-zA-Z0-9.-]/g, "_");
    const uniqueSuffix = crypto.randomBytes(6).toString("hex");
    const savedFileName = `${Date.now()}_${uniqueSuffix}_${sanitizedBase}`;
    const filePath = path.join(this.uploadDir, savedFileName);

    await fs.writeFile(filePath, fileBuffer);

    return {
      id: crypto.randomUUID(),
      fileName: originalName,
      fileUrl: `/uploads/${savedFileName}`,
      fileType: mimeType,
      fileSize: fileBuffer.length,
    };
  }

  async deleteFile(fileUrl: string): Promise<void> {
    try {
      const fileName = path.basename(fileUrl);
      const filePath = path.join(this.uploadDir, fileName);
      await fs.unlink(filePath);
    } catch (err) {
      console.warn("Could not delete local file:", err);
    }
  }
}

export class DatabaseStorageAdapter implements StorageAdapter {
  async uploadFile(
    fileBuffer: Buffer,
    originalName: string,
    mimeType: string
  ): Promise<StoredFile> {
    const base64 = fileBuffer.toString("base64");
    return {
      id: crypto.randomUUID(),
      fileName: originalName,
      fileUrl: `data:${mimeType};base64,${base64}`,
      fileType: mimeType,
      fileSize: fileBuffer.length,
    };
  }
}

export function getStorageAdapter(): StorageAdapter {
  return new DatabaseStorageAdapter();
}

