import { NextRequest } from "next/server";
import { FridayRoleId, Role } from "./types";
import {
  DEFAULT_SESSION_USER,
  SessionUser,
  toClientUser,
} from "./accounts";
import { FRIDAY_ROLES, parseRoleId, roleIdToLegacyRole } from "./rbac";

export { DEFAULT_SESSION_USER, toClientUser };
export type { SessionUser };

export function generateEmpCode(email: string, role: Role): string {
  const prefix =
    role === "FINANCE" ? "FIN" : role === "MANAGER" ? "MGR" : "EMP";
  let hash = 0;
  for (let i = 0; i < email.length; i++) {
    hash = (hash * 31 + email.charCodeAt(i)) % 9000;
  }
  const num = String(100 + (Math.abs(hash) % 899)).padStart(4, "0");
  return `${prefix}-${num}`;
}

export function getConfiguredApiKey(): string | undefined {
  const key =
    process.env.FRIDAY_INTERNAL_API_KEY?.trim() ||
    process.env.EXTERNAL_API_KEY?.trim();
  return key || undefined;
}

export function extractApiKey(request: NextRequest): string | undefined {
  const key =
    request.headers.get("x-friday-api-key")?.trim() ||
    request.headers.get("x-api-key")?.trim() ||
    request.headers
      .get("authorization")
      ?.replace(/^Bearer\s+/i, "")
      .trim();
  return key || undefined;
}

export function getSessionFromRequest(
  request: NextRequest
): SessionUser | null {
  const configuredKey = getConfiguredApiKey();
  const headerKey = extractApiKey(request);
  const requestOrigin = request.headers.get("origin")?.trim();
  const isCrossOrigin = Boolean(
    requestOrigin && requestOrigin !== request.nextUrl.origin
  );
  const hasExternalIdentityHeaders = Boolean(
    request.headers.get("x-user-email") ||
      request.headers.get("x-user-role-id") ||
      request.headers.get("x-user-id")
  );
  const isExternalContext = Boolean(
    headerKey || isCrossOrigin || hasExternalIdentityHeaders
  );

  // Enforce configured API key on external / cross-origin requests
  if (configuredKey && isExternalContext) {
    if (!headerKey || headerKey !== configuredKey) {
      return null;
    }
  }

  // Build identity directly from friday-v3 headers
  if (isExternalContext && (!configuredKey || headerKey === configuredKey)) {
    const extEmail = request.headers
      .get("x-user-email")
      ?.trim()
      .toLowerCase();
    const extUserId = request.headers.get("x-user-id")?.trim() || undefined;
    const rawRoleId = request.headers.get("x-user-role-id")?.trim();
    const rawRole = request.headers.get("x-user-role")?.trim();

    if (extEmail) {
      const explicitRoleId: FridayRoleId =
        rawRoleId || rawRole ? parseRoleId(rawRoleId, rawRole) : 4;
      const role = roleIdToLegacyRole(explicitRoleId);
      const name =
        request.headers.get("x-user-name")?.trim() ||
        extEmail.split("@")[0];

      return {
        userId: extUserId,
        name,
        email: extEmail,
        role,
        roleId: explicitRoleId,
        empCode: generateEmpCode(extEmail, role),
        department: FRIDAY_ROLES[explicitRoleId],
        bankName: null,
        bankAccountNumber: null,
        bankAccountHolder: null,
      };
    }

    if (headerKey || rawRoleId || rawRole) {
      const roleId: FridayRoleId =
        rawRoleId || rawRole ? parseRoleId(rawRoleId, rawRole) : 2;
      const role = roleIdToLegacyRole(roleId);
      return {
        userId: extUserId || "friday-service",
        name: request.headers.get("x-user-name")?.trim() || "Friday Portal",
        email: "friday-integration@company.com.my",
        role,
        roleId,
        empCode: "EXT-0001",
        department: FRIDAY_ROLES[roleId],
        bankName: null,
        bankAccountNumber: null,
        bankAccountHolder: null,
      };
    }
  }

  return DEFAULT_SESSION_USER;
}
