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

  // Merge preset directory accounts with any additional users in PostgreSQL if reachable
  const accounts: SessionUser[] = [...DIRECTORY_ACCOUNTS];
  if (isDbAvailable()) {
    try {
      const dbUsers = await prisma.user.findMany({
        orderBy: { createdAt: "asc" },
      });
      for (const dbUser of dbUsers) {
        const exists = accounts.some(
          (a) => a.email.toLowerCase() === dbUser.email.toLowerCase()
        );
        if (!exists) {
          const role = (dbUser.role as Role) || "EMPLOYEE";
          accounts.push({
            name: dbUser.name,
            email: dbUser.email,
            role,
            empCode: generateEmpCode(dbUser.email, role),
            department:
              role === "FINANCE"
                ? "Finance"
                : role === "MANAGER"
                ? "Management"
                : "General",
          });
        }
      }
    } catch {
      markDbOffline();
    }
  }

  if (!session) {
    return NextResponse.json({
      authenticated: false,
      user: null,
      accounts,
    });
  }

  // Ensure the active custom account also appears in the switcher list
  if (
    !accounts.some(
      (a) => a.email.toLowerCase() === session.email.toLowerCase()
    )
  ) {
    accounts.unshift(session);
  }

  return NextResponse.json({
    authenticated: true,
    user: toClientUser(session),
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

    // Check if account matches directory preset
    const preset = DIRECTORY_ACCOUNTS.find(
      (a) => a.email.toLowerCase() === rawEmail
    );

    let sessionUser: SessionUser;

    if (preset && !rawName) {
      sessionUser = preset;
    } else {
      // Check PostgreSQL for existing user if reachable
      let existingDbUser: { id: string; name: string; email: string; role: string } | null =
        null;
      if (isDbAvailable()) {
        try {
          existingDbUser = await prisma.user.findUnique({
            where: { email: rawEmail },
          });
        } catch {
          markDbOffline();
        }
      }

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
        empCode: preset?.empCode || generateEmpCode(rawEmail, role),
        department:
          preset?.department ||
          (role === "FINANCE"
            ? "Finance"
            : role === "MANAGER"
            ? "Management"
            : "Operations"),
      };
    }

    // Sync user to PostgreSQL if database is connected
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
      maxAge: 60 * 60 * 24 * 30, // 30 days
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
