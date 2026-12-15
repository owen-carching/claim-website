import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { prisma } from "./db";
import { ClaimItem, ClaimCategory, ClaimStatus, KpiSummary, User } from "./types";
import {
  ClaimCategory as PrismaClaimCategory,
  ClaimStatus as PrismaClaimStatus,
} from "@prisma/client";

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "claims.json");

interface DataStore {
  user: User;
  claims: ClaimItem[];
}

const DEFAULT_USER: User = {
  id: "user_my_01",
  name: "Ahmad Faiz",
  email: "ahmad.faiz@company.com.my",
  role: "EMPLOYEE",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const SEED_CLAIMS: ClaimItem[] = [
  {
    id: "claim_seed_1",
    claimReportId: "report_1",
    category: "MILEAGE",
    title: "Client Site Inspection: KLCC to Cyberjaya Tech Hub",
    date: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    originName: "Kuala Lumpur City Centre (KLCC), Kuala Lumpur",
    destName: "Cyberjaya Silicon Valley Park, Cyberjaya, Selangor",
    distanceKm: 72.4,
    ratePerKm: 0.6,
    isRoundTrip: true,
    amount: 43.44,
    notes: "Site visit for Q4 system migration and client briefing.",
    status: "APPROVED",
    attachments: [],
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "claim_seed_2",
    claimReportId: "report_1",
    category: "PARKING",
    title: "Parking at KL Sentral Nu Sentral Mall",
    date: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    originName: null,
    destName: null,
    distanceKm: null,
    ratePerKm: null,
    isRoundTrip: false,
    amount: 15.0,
    notes: "Attended vendor briefing at Aloft KL Sentral.",
    status: "SUBMITTED",
    attachments: [
      {
        id: "att_1",
        claimItemId: "claim_seed_2",
        fileName: "parking_receipt_klsentral.png",
        fileUrl: "https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=600&auto=format&fit=crop&q=80",
        fileType: "image/png",
        fileSize: 142800,
        createdAt: new Date().toISOString(),
      },
    ],
    createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "claim_seed_3",
    claimReportId: "report_1",
    category: "TOLL",
    title: "MEX Highway Toll Claim (Putrajaya - KL)",
    date: new Date().toISOString().split("T")[0],
    originName: null,
    destName: null,
    distanceKm: null,
    ratePerKm: null,
    isRoundTrip: false,
    amount: 7.5,
    notes: "Touch 'n Go RFID toll deduction for client trip.",
    status: "DRAFT",
    attachments: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

async function ensureDataFile(): Promise<DataStore> {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const content = await fs.readFile(DATA_FILE, "utf-8");
    return JSON.parse(content) as DataStore;
  } catch {
    const initialData: DataStore = {
      user: DEFAULT_USER,
      claims: SEED_CLAIMS,
    };
    await fs.writeFile(DATA_FILE, JSON.stringify(initialData, null, 2), "utf-8");
    return initialData;
  }
}

async function saveDataFile(data: DataStore): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2), "utf-8");
}

let isPrismaReachable: boolean | null = null;

async function checkPrisma(): Promise<boolean> {
  if (isPrismaReachable !== null) return isPrismaReachable;
  try {
    await prisma.$queryRaw`SELECT 1`;
    isPrismaReachable = true;
  } catch {
    isPrismaReachable = false;
  }
  return isPrismaReachable;
}

export async function getClaims(): Promise<ClaimItem[]> {
  const hasDb = await checkPrisma();
  if (hasDb) {
    try {
      const items = await prisma.claimItem.findMany({
        include: {
          attachments: true,
          claimReport: true,
        },
        orderBy: { createdAt: "desc" },
      });
      return items.map((item) => ({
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
      }));
    } catch (err) {
      console.warn("Prisma query failed, falling back to local file store:", err);
    }
  }

  const data = await ensureDataFile();
  return data.claims.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function createClaim(itemData: {
  category: ClaimItem["category"];
  title: string;
  date: string;
  originName?: string | null;
  destName?: string | null;
  distanceKm?: number | null;
  ratePerKm?: number | null;
  isRoundTrip?: boolean | null;
  amount: number;
  notes?: string | null;
  attachments?: Array<{
    fileName: string;
    fileUrl: string;
    fileType: string;
    fileSize: number;
  }>;
}): Promise<ClaimItem> {
  const hasDb = await checkPrisma();
  if (hasDb) {
    try {
      let defaultUser = await prisma.user.findFirst();
      if (!defaultUser) {
        defaultUser = await prisma.user.create({
          data: {
            name: DEFAULT_USER.name,
            email: DEFAULT_USER.email,
            role: "EMPLOYEE",
          },
        });
      }

      let report = await prisma.claimReport.findFirst({
        where: { userId: defaultUser.id, status: "DRAFT" },
      });
      if (!report) {
        report = await prisma.claimReport.create({
          data: {
            userId: defaultUser.id,
            title: `Expenses - ${new Date().toLocaleString("en-MY", { month: "short", year: "numeric" })}`,
            status: "DRAFT",
            totalAmount: 0,
          },
        });
      }

      const created = await prisma.claimItem.create({
        data: {
          claimReportId: report.id,
          category: itemData.category as PrismaClaimCategory,
          title: itemData.title,
          date: new Date(itemData.date),
          originName: itemData.originName || null,
          destName: itemData.destName || null,
          distanceKm: itemData.distanceKm ? Number(itemData.distanceKm) : null,
          ratePerKm: itemData.ratePerKm ? Number(itemData.ratePerKm) : null,
          isRoundTrip: Boolean(itemData.isRoundTrip),
          amount: Number(itemData.amount),
          notes: itemData.notes || null,
          attachments: {
            create: (itemData.attachments || []).map((att) => ({
              fileName: att.fileName,
              fileUrl: att.fileUrl,
              fileType: att.fileType,
              fileSize: att.fileSize,
            })),
          },
        },
        include: {
          attachments: true,
        },
      });

      return {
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
        status: report.status as ClaimStatus,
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
    } catch (err) {
      console.warn("Prisma create failed, falling back to local file store:", err);
    }
  }

  const data = await ensureDataFile();
  const newItemId = `claim_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const now = new Date().toISOString();

  const newClaim: ClaimItem = {
    id: newItemId,
    claimReportId: "report_1",
    category: itemData.category,
    title: itemData.title,
    date: itemData.date,
    originName: itemData.originName || null,
    destName: itemData.destName || null,
    distanceKm: itemData.distanceKm ? Number(itemData.distanceKm) : null,
    ratePerKm: itemData.ratePerKm ? Number(itemData.ratePerKm) : null,
    isRoundTrip: Boolean(itemData.isRoundTrip),
    amount: Number(itemData.amount),
    notes: itemData.notes || null,
    status: "SUBMITTED",
    attachments: (itemData.attachments || []).map((att) => ({
      id: crypto.randomUUID(),
      claimItemId: newItemId,
      fileName: att.fileName,
      fileUrl: att.fileUrl,
      fileType: att.fileType,
      fileSize: att.fileSize,
      createdAt: now,
    })),
    createdAt: now,
    updatedAt: now,
  };

  data.claims.unshift(newClaim);
  await saveDataFile(data);
  return newClaim;
}

export async function updateClaimStatus(
  id: string,
  status: ClaimStatus
): Promise<ClaimItem | null> {
  const hasDb = await checkPrisma();
  if (hasDb) {
    try {
      const item = await prisma.claimItem.findUnique({
        where: { id },
        include: { claimReport: true },
      });
      if (item) {
        await prisma.claimReport.update({
          where: { id: item.claimReportId },
          data: { status: status as PrismaClaimStatus },
        });
      }
    } catch (err) {
      console.warn("Prisma update status failed, fallback to local file store:", err);
    }
  }

  const data = await ensureDataFile();
  const index = data.claims.findIndex((c) => c.id === id);
  if (index === -1) return null;

  data.claims[index].status = status;
  data.claims[index].updatedAt = new Date().toISOString();
  await saveDataFile(data);
  return data.claims[index];
}

export async function deleteClaim(id: string): Promise<boolean> {
  const hasDb = await checkPrisma();
  if (hasDb) {
    try {
      await prisma.claimItem.delete({
        where: { id },
      });
    } catch (err) {
      console.warn("Prisma delete failed, fallback to local store:", err);
    }
  }

  const data = await ensureDataFile();
  const initialLength = data.claims.length;
  data.claims = data.claims.filter((c) => c.id !== id);
  await saveDataFile(data);
  return data.claims.length < initialLength;
}

export async function getKpiSummary(): Promise<KpiSummary> {
  const claims = await getClaims();
  const totalClaimAmount = claims.reduce((acc, c) => acc + (c.amount || 0), 0);
  const totalMileageKm = claims.reduce((acc, c) => acc + (c.distanceKm || 0), 0);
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

