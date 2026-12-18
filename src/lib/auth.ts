import crypto from "crypto";
import { NextRequest } from "next/server";
import { FridayRoleId, Role } from "./types";
import {
  DEFAULT_SESSION_USER,
  DIRECTORY_ACCOUNTS,
  SessionUser,
  toClientUser,
} from "./accounts";
import { FRIDAY_ROLES, parseRoleId, roleIdToLegacyRole } from "./rbac";

export { DEFAULT_SESSION_USER, DIRECTORY_ACCOUNTS, toClientUser };
export type { SessionUser };

export const SESSION_COOKIE_NAME = "payback_session";
export const LOGGED_OUT_COOKIE_NAME = "payback_logged_out";

const SESSION_SECRET =
  process.env.SESSION_SECRET || "payback-corporate-claims-secret-key-2026";

function signPayload(payloadBase64: string): string {
  return crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payloadBase64)
    .digest("base64url");
}

export function encodeSessionToken(user: SessionUser): string {
  const payloadBase64 = Buffer.from(JSON.stringify(user), "utf-8").toString(
    "base64url"
  );
  const sig = signPayload(payloadBase64);
  return `${payloadBase64}.${sig}`;
}

export function decodeSessionToken(token: string): SessionUser | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [payloadBase64, sig] = parts;
    const expectedSig = signPayload(payloadBase64);
    if (sig !== expectedSig) return null;
    const parsed = JSON.parse(
      Buffer.from(payloadBase64, "base64url").toString("utf-8")
    );
    if (!parsed?.email || !parsed?.name || !parsed?.role) return null;
    const roleId = parseRoleId(parsed.roleId, parsed.role);
    return {
      ...parsed,
      roleId,
    } as SessionUser;
  } catch {
    return null;
  }
}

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

  // Handle external microservice identity headers (friday-v3)
  if (isExternalContext && (!configuredKey || headerKey === configuredKey)) {
    const extEmail = request.headers
      .get("x-user-email")
      ?.trim()
      .toLowerCase();
    const extUserId = request.headers.get("x-user-id")?.trim() || undefined;
    const rawRoleId = request.headers.get("x-user-role-id")?.trim();
    const rawRole = request.headers.get("x-user-role")?.trim();

    if (extEmail) {
      const preset = DIRECTORY_ACCOUNTS.find(
        (a) => a.email.toLowerCase() === extEmail
      );
      const explicitRoleId: FridayRoleId =
        rawRoleId || rawRole
          ? parseRoleId(rawRoleId, rawRole)
          : preset?.roleId ?? 4;
      const role = roleIdToLegacyRole(explicitRoleId);
      const name =
        request.headers.get("x-user-name")?.trim() ||
        preset?.name ||
        extEmail.split("@")[0];

      return {
        userId: extUserId,
        name,
        email: extEmail,
        role,
        roleId: explicitRoleId,
        empCode: preset?.empCode || generateEmpCode(extEmail, role),
        department: preset?.department || FRIDAY_ROLES[explicitRoleId],
        bankName: preset?.bankName ?? null,
        bankAccountNumber: preset?.bankAccountNumber ?? null,
        bankAccountHolder: preset?.bankAccountHolder ?? null,
      };
    }

    // Valid service key without x-user-email header (allows explicit x-user-role-id, else defaults to Admin 2)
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
      };
    }
  }

  const loggedOut = request.cookies.get(LOGGED_OUT_COOKIE_NAME)?.value;
  if (loggedOut === "1") {
    return null;
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    const decoded = decodeSessionToken(token);
    if (decoded) return decoded;
  }

  return DEFAULT_SESSION_USER;
}
