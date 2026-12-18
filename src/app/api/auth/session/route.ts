import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  DIRECTORY_ACCOUNTS,
  encodeSessionToken,
  generateEmpCode,
  getSessionFromRequest,
  LOGGED_OUT_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  SessionUser,
  toClientUser,
} from "@/lib/auth";
import { Role } from "@/lib/types";
import { parseRoleId } from "@/lib/rbac";
import { Role as PrismaRole } from "@prisma/client";

export const dynamic = "force-dynamic";

const VALID_ROLES: Role[] = ["EMPLOYEE", "MANAGER", "FINANCE"];

// Short circuit-breaker so login/switching stays instant if PostgreSQL is offline
let dbOfflineUntil = 0;

function isDbAvailable(): boolean {
  return Date.now() >= dbOfflineUntil;
}

function markDbOffline() {
  dbOfflineUntil = Date.now() + 15_000;
}

export async function GET(request: NextRequest) {
  const session = getSessionFromRequest(request);

  const accounts: SessionUser[] = [...DIRECTORY_ACCOUNTS];
  let activeSession = session;

  if (isDbAvailable()) {
    try {
      const dbUsers = await prisma.user.findMany({
        orderBy: { createdAt: "asc" },
      });
      for (const dbUser of dbUsers) {
        const existingIdx = accounts.findIndex(
          (a) => a.email.toLowerCase() === dbUser.email.toLowerCase()
        );
        if (existingIdx >= 0) {
          accounts[existingIdx] = {
            ...accounts[existingIdx],
            bankName: dbUser.bankName ?? accounts[existingIdx].bankName,
            bankAccountNumber:
              dbUser.bankAccountNumber ??
              accounts[existingIdx].bankAccountNumber,
            bankAccountHolder:
              dbUser.bankAccountHolder ??
              accounts[existingIdx].bankAccountHolder,
          };
        } else {
          const role = (dbUser.role as Role) || "EMPLOYEE";
          accounts.push({
            name: dbUser.name,
            email: dbUser.email,
            role,
            roleId: parseRoleId(undefined, role),
            empCode: generateEmpCode(dbUser.email, role),
            department:
              role === "FINANCE"
                ? "Finance"
                : role === "MANAGER"
                ? "Management"
                : "General",
            bankName: dbUser.bankName,
            bankAccountNumber: dbUser.bankAccountNumber,
            bankAccountHolder: dbUser.bankAccountHolder,
          });
        }

        if (
          activeSession &&
          dbUser.email.toLowerCase() === activeSession.email.toLowerCase()
        ) {
          activeSession = {
            ...activeSession,
            bankName: dbUser.bankName ?? activeSession.bankName,
            bankAccountNumber:
              dbUser.bankAccountNumber ?? activeSession.bankAccountNumber,
            bankAccountHolder:
              dbUser.bankAccountHolder ?? activeSession.bankAccountHolder,
          };
        }
      }
    } catch {
      markDbOffline();
    }
  }

  if (!activeSession) {
    return NextResponse.json({
      authenticated: false,
      user: null,
      accounts,
    });
  }

  if (
    !accounts.some(
      (a) => a.email.toLowerCase() === activeSession!.email.toLowerCase()
    )
  ) {
    accounts.unshift(activeSession);
  }

  return NextResponse.json({
    authenticated: true,
    user: toClientUser(activeSession),
    accounts,
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const rawEmail = String(body.email || "")
      .trim()
      .toLowerCase();
    const rawName = String(body.name || "").trim();
    const rawRole = String(body.role || "").toUpperCase() as Role;

    if (!rawEmail || !rawEmail.includes("@")) {
      return NextResponse.json(
        { error: "Please enter a valid work email address." },
        { status: 400 }
      );
    }

    const preset = DIRECTORY_ACCOUNTS.find(
      (a) => a.email.toLowerCase() === rawEmail
    );

    let existingDbUser: {
      id: string;
      name: string;
      email: string;
      role: string;
      bankName: string | null;
      bankAccountNumber: string | null;
      bankAccountHolder: string | null;
    } | null = null;

    if (isDbAvailable()) {
      try {
        existingDbUser = await prisma.user.findUnique({
          where: { email: rawEmail },
        });
      } catch {
        markDbOffline();
      }
    }

    let sessionUser: SessionUser;

    if (preset && !rawName) {
      sessionUser = {
        ...preset,
        bankName: existingDbUser?.bankName ?? preset.bankName,
        bankAccountNumber:
          existingDbUser?.bankAccountNumber ?? preset.bankAccountNumber,
        bankAccountHolder:
          existingDbUser?.bankAccountHolder ?? preset.bankAccountHolder,
      };
    } else {
      const derivedName =
        rawName ||
        preset?.name ||
        existingDbUser?.name ||
        rawEmail
          .split("@")[0]
          .split(/[._-]/)
          .filter(Boolean)
          .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
          .join(" ");

      const role: Role = VALID_ROLES.includes(rawRole)
        ? rawRole
        : (preset?.role as Role) ||
          (existingDbUser?.role as Role) ||
          "EMPLOYEE";

      sessionUser = {
        name: derivedName || "Staff Member",
        email: rawEmail,
        role,
        roleId: parseRoleId(undefined, role),
        empCode: preset?.empCode || generateEmpCode(rawEmail, role),
        department:
          preset?.department ||
          (role === "FINANCE"
            ? "Finance"
            : role === "MANAGER"
            ? "Management"
            : "Operations"),
        bankName: existingDbUser?.bankName ?? preset?.bankName ?? null,
        bankAccountNumber:
          existingDbUser?.bankAccountNumber ??
          preset?.bankAccountNumber ??
          null,
        bankAccountHolder:
          existingDbUser?.bankAccountHolder ??
          preset?.bankAccountHolder ??
          null,
      };
    }

    let dbId: string | undefined;
    if (isDbAvailable()) {
      try {
        const upserted = await prisma.user.upsert({
          where: { email: sessionUser.email },
          update: {
            name: sessionUser.name,
            role: sessionUser.role as PrismaRole,
          },
          create: {
            name: sessionUser.name,
            email: sessionUser.email,
            role: sessionUser.role as PrismaRole,
            bankName: sessionUser.bankName ?? null,
            bankAccountNumber: sessionUser.bankAccountNumber ?? null,
            bankAccountHolder: sessionUser.bankAccountHolder ?? null,
          },
        });
        dbId = upserted.id;
      } catch {
        markDbOffline();
      }
    }

    const token = encodeSessionToken(sessionUser);
    const response = NextResponse.json({
      success: true,
      user: toClientUser(sessionUser, dbId),
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    response.cookies.set(LOGGED_OUT_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });

    return response;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Sign-in failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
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

    if (
      isEditingOther &&
      session.role !== "MANAGER" &&
      session.role !== "FINANCE"
    ) {
      return NextResponse.json(
        { error: "Only Manager or Finance can update another employee's bank details." },
        { status: 403 }
      );
    }

    const targetEmail = isEditingOther
      ? requestedEmail
      : session.email.toLowerCase();
    const targetName =
      isEditingOther && typeof body.targetName === "string" && body.targetName.trim()
        ? body.targetName.trim()
        : session.name;
    const bankAccountHolder = String(
      body.bankAccountHolder || targetName
    ).trim();

    if (!bankName || !bankAccountNumber) {
      return NextResponse.json(
        { error: "Bank name and account number are required." },
        { status: 400 }
      );
    }

    let dbId: string | undefined;
    let targetRole: Role = session.role;
    if (isDbAvailable()) {
      try {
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
        dbId = upserted.id;
        targetRole = (upserted.role as Role) || targetRole;
      } catch {
        markDbOffline();
      }
    }

    if (isEditingOther) {
      const targetSession: SessionUser = {
        name: targetName,
        email: targetEmail,
        role: targetRole,
        roleId: parseRoleId(undefined, targetRole),
        empCode: generateEmpCode(targetEmail, targetRole),
        department:
          targetRole === "FINANCE"
            ? "Finance"
            : targetRole === "MANAGER"
            ? "Management"
            : "General",
        bankName,
        bankAccountNumber,
        bankAccountHolder,
      };
      return NextResponse.json({
        success: true,
        user: toClientUser(targetSession, dbId),
      });
    }

    const updatedSession: SessionUser = {
      ...session,
      bankName,
      bankAccountNumber,
      bankAccountHolder,
    };

    const token = encodeSessionToken(updatedSession);
    const response = NextResponse.json({
      success: true,
      user: toClientUser(updatedSession, dbId),
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return response;
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to save bank details";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  response.cookies.set(LOGGED_OUT_COOKIE_NAME, "1", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}
