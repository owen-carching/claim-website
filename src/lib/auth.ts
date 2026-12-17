import crypto from "crypto";
import { NextRequest } from "next/server";
import { Role } from "./types";
import {
  DEFAULT_SESSION_USER,
  DIRECTORY_ACCOUNTS,
  SessionUser,
  toClientUser,
} from "./accounts";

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
    return parsed as SessionUser;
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

export function getSessionFromRequest(
  request: NextRequest
): SessionUser | null {
  // 1. Check external API key (for separate frontends like friday-v3)
  const configuredKey = process.env.EXTERNAL_API_KEY?.trim();
  if (configuredKey) {
    const headerKey =
      request.headers.get("x-api-key")?.trim() ||
      request.headers
        .get("authorization")
        ?.replace(/^Bearer\s+/i, "")
        .trim();

    if (headerKey && headerKey === configuredKey) {
      const extEmail = request.headers.get("x-user-email")?.trim().toLowerCase();
      if (extEmail) {
        const preset = DIRECTORY_ACCOUNTS.find(
          (a) => a.email.toLowerCase() === extEmail
        );
        if (preset) return preset;

        const rawRole = (
          request.headers.get("x-user-role")?.trim().toUpperCase() || "EMPLOYEE"
        ) as Role;
        const role: Role =
          rawRole === "MANAGER" || rawRole === "FINANCE" ? rawRole : "EMPLOYEE";
        const name =
          request.headers.get("x-user-name")?.trim() ||
          extEmail.split("@")[0];

        return {
          name,
          email: extEmail,
          role,
          empCode: generateEmpCode(extEmail, role),
          department: "External",
        };
      }

      // Default external service session has reviewer access
      return {
        name: "Friday Portal",
        email: "friday-integration@company.com.my",
        role: "FINANCE",
        empCode: "EXT-0001",
        department: "Finance",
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
