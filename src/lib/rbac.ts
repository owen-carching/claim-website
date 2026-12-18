import { NextResponse } from "next/server";
import { FridayRoleId, Role } from "./types";

export const FRIDAY_ROLES: Record<FridayRoleId, string> = {
  1: "Founder",
  2: "Administrator",
  3: "Manager",
  4: "Contributor",
  5: "Guest",
};

/**
 * Hierarchical RBAC check matching friday-v3's 5-tier system:
 * 1 = Founder, 2 = Administrator, 3 = Manager, 4 = Contributor, 5 = Guest.
 * Lower roleId means higher privilege (roleId <= minRole).
 */
export function hasMinRole(roleId: number, minRole: FridayRoleId): boolean {
  return Number.isInteger(roleId) && roleId >= 1 && roleId <= minRole;
}

export function parseRoleId(
  rawRoleId?: string | number | null,
  rawRole?: string | null
): FridayRoleId {
  if (rawRoleId !== undefined && rawRoleId !== null && rawRoleId !== "") {
    const parsed = Number(rawRoleId);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 5) {
      return parsed as FridayRoleId;
    }
  }

  if (rawRole) {
    const normalized = rawRole.trim().toUpperCase();
    if (normalized === "FOUNDER" || normalized === "1") return 1;
    if (
      normalized === "ADMINISTRATOR" ||
      normalized === "ADMIN" ||
      normalized === "FINANCE" ||
      normalized === "2"
    ) {
      return 2;
    }
    if (normalized === "MANAGER" || normalized === "3") return 3;
    if (
      normalized === "CONTRIBUTOR" ||
      normalized === "EMPLOYEE" ||
      normalized === "4"
    ) {
      return 4;
    }
    if (normalized === "GUEST" || normalized === "5") return 5;
  }

  return 4;
}

export function roleIdToLegacyRole(roleId: FridayRoleId): Role {
  if (roleId <= 2) return "FINANCE";
  if (roleId === 3) return "MANAGER";
  return "EMPLOYEE";
}

export function unauthorizedResponse(
  message = "Authentication required"
): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error: "Unauthorized",
      message,
    },
    { status: 401 }
  );
}

export function forbiddenResponse(
  message = "You do not have permission to perform this action."
): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error: "Forbidden",
      message,
    },
    { status: 403 }
  );
}
