import { prisma } from "./db";
import { SessionUser } from "./accounts";
import {
  ClaimCategory,
  ClaimItem,
  ClaimStatus,
  ExpenseCategoryItem,
} from "./types";
import {
  ClaimCategory as PrismaClaimCategory,
  ExpenseCategory,
  Prisma,
} from "@prisma/client";

export const DEFAULT_CATEGORIES: Array<{
  code: PrismaClaimCategory;
  name: string;
  description: string;
  isMileage: boolean;
  sortOrder: number;
}> = [
  {
    code: "MILEAGE",
    name: "Mileage",
    description: "Business travel distance calculated at standard KM rate",
    isMileage: true,
    sortOrder: 1,
  },
  {
    code: "PARKING",
    name: "Parking",
    description: "Parking fees during business travel or client visits",
    isMileage: false,
    sortOrder: 2,
  },
  {
    code: "TOLL",
    name: "Toll",
    description: "Highway toll and Touch 'n Go charges",
    isMileage: false,
    sortOrder: 3,
  },
  {
    code: "MEALS",
    name: "Meals",
    description: "Client meals and business travel subsistence",
    isMileage: false,
    sortOrder: 4,
  },
  {
    code: "LODGING",
    name: "Lodging",
    description: "Hotel and business trip accommodation",
    isMileage: false,
    sortOrder: 5,
  },
  {
    code: "OTHER",
    name: "Other",
    description: "Miscellaneous approved business expenses",
    isMileage: false,
    sortOrder: 6,
  },
];

const PRISMA_CATEGORIES = new Set<string>([
  "MILEAGE",
  "PARKING",
  "TOLL",
  "MEALS",
  "LODGING",
  "OTHER",
]);

let categoriesSeeded = false;

export const DEFAULT_MILEAGE_RATE_FALLBACK = 0.65;

export async function getDefaultMileageRate(): Promise<number> {
  const existing = await prisma.claimsSettings.findUnique({
    where: { id: "default" },
  });
  if (existing && existing.defaultMileageRate > 0) {
    return existing.defaultMileageRate;
  }
  const created = await prisma.claimsSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      defaultMileageRate: DEFAULT_MILEAGE_RATE_FALLBACK,
    },
  });
  return created.defaultMileageRate;
}

export async function ensureDefaultCategories(): Promise<void> {
  if (categoriesSeeded) return;
  const count = await prisma.expenseCategory.count();
  if (count === 0) {
    for (const cat of DEFAULT_CATEGORIES) {
      await prisma.expenseCategory.upsert({
        where: { code: cat.code },
        update: {},
        create: {
          code: cat.code,
          name: cat.name,
          description: cat.description,
          isMileage: cat.isMileage,
          isActive: true,
          sortOrder: cat.sortOrder,
        },
      });
    }
  }
  categoriesSeeded = true;
}

export function slugifyCategoryCode(name: string): string {
  return name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

export function toPrismaCategoryEnum(code?: string | null): PrismaClaimCategory {
  const upper = code?.trim().toUpperCase() || "OTHER";
  if (PRISMA_CATEGORIES.has(upper)) {
    return upper as PrismaClaimCategory;
  }
  return "OTHER";
}

export async function resolveCategoryInput(input: {
  categoryId?: string | null;
  category?: string | null;
}): Promise<{
  categoryRecord: ExpenseCategory | null;
  prismaCategory: PrismaClaimCategory;
}> {
  await ensureDefaultCategories();

  const rawId = input.categoryId?.trim();
  const rawCodeOrName = input.category?.trim();

  if (rawId) {
    const foundById = await prisma.expenseCategory.findFirst({
      where: {
        OR: [
          { id: rawId },
          { code: { equals: rawId, mode: "insensitive" } },
        ],
      },
    });
    if (foundById) {
      return {
        categoryRecord: foundById,
        prismaCategory: toPrismaCategoryEnum(foundById.code),
      };
    }
    return {
      categoryRecord: null,
      prismaCategory: toPrismaCategoryEnum(rawCodeOrName),
    };
  }

  if (rawCodeOrName) {
    const foundByName = await prisma.expenseCategory.findFirst({
      where: {
        OR: [
          { code: { equals: rawCodeOrName, mode: "insensitive" } },
          { name: { equals: rawCodeOrName, mode: "insensitive" } },
        ],
      },
    });
    if (foundByName) {
      return {
        categoryRecord: foundByName,
        prismaCategory: toPrismaCategoryEnum(foundByName.code),
      };
    }
  }

  return {
    categoryRecord: null,
    prismaCategory: toPrismaCategoryEnum(rawCodeOrName),
  };
}

export function normalizeClaimStatus(
  raw?: string | null
): ClaimStatus | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase();
  if (
    upper === "SUBMITTED" ||
    upper === "APPROVED" ||
    upper === "REJECTED" ||
    upper === "PAID"
  ) {
    return upper as ClaimStatus;
  }
  return null;
}

export function formatStatusLabel(status: ClaimStatus): string {
  switch (status) {
    case "SUBMITTED":
      return "Submitted";
    case "APPROVED":
      return "Approved";
    case "REJECTED":
      return "Rejected";
    case "PAID":
      return "Paid";
    default:
      return status;
  }
}

export function formatExpenseCategory(
  cat: ExpenseCategory
): ExpenseCategoryItem {
  return {
    id: cat.id,
    code: cat.code,
    name: cat.name,
    description: cat.description,
    isMileage: cat.isMileage,
    isActive: cat.isActive,
    sortOrder: cat.sortOrder,
    createdAt: cat.createdAt.toISOString(),
    updatedAt: cat.updatedAt.toISOString(),
  };
}

const CLAIM_ITEM_INCLUDE = {
  attachments: true,
  categoryRef: true,
  claimReport: {
    include: {
      user: true,
    },
  },
} satisfies Prisma.ClaimItemInclude;

export type ClaimItemWithRelations = Prisma.ClaimItemGetPayload<{
  include: typeof CLAIM_ITEM_INCLUDE;
}>;

export function formatClaimItem(
  item: ClaimItemWithRelations,
  viewerSession: SessionUser
): ClaimItem {
  const itemEmail = (
    item.claimReport?.user?.email || viewerSession.email
  ).toLowerCase();
  const status = (item.claimReport?.status as ClaimStatus) || "SUBMITTED";
  const canViewBankDetails =
    viewerSession.roleId <= 3 ||
    itemEmail === viewerSession.email.toLowerCase();

  const categoryFallback =
    DEFAULT_CATEGORIES.find((c) => c.code === item.category)?.name ||
    item.category;

  const attachments = item.attachments.map((a) => ({
    id: a.id,
    claimItemId: a.claimItemId,
    fileName: a.fileName,
    fileUrl: `/api/claims/${item.id}/receipt?attachmentId=${encodeURIComponent(
      a.id
    )}`,
    fileType: a.fileType,
    fileSize: a.fileSize,
    createdAt: a.createdAt.toISOString(),
  }));

  return {
    id: item.id,
    claimReportId: item.claimReportId,
    category: item.category as ClaimCategory,
    categoryId: item.categoryId ?? item.categoryRef?.id ?? null,
    categoryName: item.categoryRef?.name || categoryFallback,
    title: item.title,
    date: item.date.toISOString().split("T")[0],
    originName: item.originName,
    destName: item.destName,
    distanceKm: item.distanceKm,
    ratePerKm: item.ratePerKm,
    isRoundTrip: item.isRoundTrip,
    amount: item.amount,
    notes: item.notes,
    status,
    statusLabel: formatStatusLabel(status),
    rejectionReason: item.claimReport?.rejectionReason ?? null,
    previousRejectionReason:
      item.claimReport?.previousRejectionReason ?? null,
    resubmitted: Boolean(item.claimReport?.resubmitted),
    reviewedBy: item.claimReport?.reviewedBy ?? null,
    reviewedAt: item.claimReport?.reviewedAt
      ? item.claimReport.reviewedAt.toISOString()
      : null,
    userId: item.claimReport?.user?.id,
    userName: item.claimReport?.user?.name || viewerSession.name,
    userEmail: itemEmail,
    userBankName: canViewBankDetails
      ? item.claimReport?.user?.bankName ?? null
      : undefined,
    userBankAccountNumber: canViewBankDetails
      ? item.claimReport?.user?.bankAccountNumber ?? null
      : undefined,
    userBankAccountHolder: canViewBankDetails
      ? item.claimReport?.user?.bankAccountHolder ?? null
      : undefined,
    attachments,
    receiptUrl: attachments.length > 0 ? `/api/claims/${item.id}/receipt` : null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export interface ClaimQueryFilters {
  status?: string | null;
  categoryId?: string | null;
  workerEmail?: string | null;
  userId?: string | null;
  search?: string | null;
}

export async function fetchClaimsForSession(
  session: SessionUser,
  filters: ClaimQueryFilters = {}
): Promise<ClaimItem[]> {
  await ensureDefaultCategories();

  const isManagerOrAbove = session.roleId <= 3;
  const whereConditions: Prisma.ClaimItemWhereInput[] = [];

  // Contributors (roleId >= 4) strictly see only their own claims
  if (!isManagerOrAbove) {
    whereConditions.push({
      claimReport: {
        user: {
          email: session.email.toLowerCase(),
        },
      },
    });
  } else {
    const workerEmail = filters.workerEmail?.trim().toLowerCase();
    const userId = filters.userId?.trim();
    if (workerEmail) {
      whereConditions.push({
        claimReport: {
          user: {
            email: { equals: workerEmail, mode: "insensitive" },
          },
        },
      });
    } else if (userId) {
      whereConditions.push({
        claimReport: {
          user: {
            OR: [
              { id: userId },
              { email: { equals: userId, mode: "insensitive" } },
            ],
          },
        },
      });
    }
  }

  // Status filter (supports single or comma-separated values)
  if (filters.status && filters.status.trim().toUpperCase() !== "ALL") {
    const statuses = filters.status
      .split(",")
      .map((s) => normalizeClaimStatus(s))
      .filter((s): s is ClaimStatus => s !== null);
    if (statuses.length > 0) {
      whereConditions.push({
        claimReport: {
          status: { in: statuses },
        },
      });
    }
  }

  // Category filter (supports categoryId or legacy enum code)
  if (filters.categoryId && filters.categoryId.trim().toUpperCase() !== "ALL") {
    const catParam = filters.categoryId.trim();
    const catOr: Prisma.ClaimItemWhereInput[] = [{ categoryId: catParam }];
    if (PRISMA_CATEGORIES.has(catParam.toUpperCase())) {
      catOr.push({ category: catParam.toUpperCase() as PrismaClaimCategory });
    } else {
      catOr.push({
        categoryRef: {
          code: { equals: catParam, mode: "insensitive" },
        },
      });
    }
    whereConditions.push({ OR: catOr });
  }

  // Search filter
  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim();
    whereConditions.push({
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { notes: { contains: q, mode: "insensitive" } },
        { originName: { contains: q, mode: "insensitive" } },
        { destName: { contains: q, mode: "insensitive" } },
        { categoryRef: { name: { contains: q, mode: "insensitive" } } },
        {
          claimReport: {
            user: {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
              ],
            },
          },
        },
      ],
    });
  }

  const items = await prisma.claimItem.findMany({
    where: whereConditions.length > 0 ? { AND: whereConditions } : undefined,
    include: CLAIM_ITEM_INCLUDE,
    orderBy: {
      createdAt: "desc",
    },
  });

  return items.map((item) => formatClaimItem(item, session));
}
