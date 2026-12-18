import { NextRequest, NextResponse } from "next/server";

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, "");
}

function getAllowedOrigin(request: NextRequest): {
  allowOrigin: string;
  isAllowed: boolean;
} {
  const configured = process.env.ALLOWED_ORIGINS?.trim();
  const requestOrigin = request.headers.get("origin");
  const normalizedRequestOrigin = requestOrigin
    ? normalizeOrigin(requestOrigin)
    : null;

  if (!configured || configured === "*") {
    return {
      allowOrigin: normalizedRequestOrigin || "*",
      isAllowed: true,
    };
  }

  const allowedList = configured
    .split(",")
    .map(normalizeOrigin)
    .filter(Boolean);

  if (normalizedRequestOrigin) {
    const matched = allowedList.includes(normalizedRequestOrigin);
    return {
      allowOrigin: matched ? normalizedRequestOrigin : allowedList[0] || "",
      isAllowed: matched || normalizedRequestOrigin === request.nextUrl.origin,
    };
  }

  return {
    allowOrigin: allowedList[0] || "*",
    isAllowed: true,
  };
}

function applyCorsHeaders(
  response: NextResponse,
  request: NextRequest
): NextResponse {
  const { allowOrigin } = getAllowedOrigin(request);
  if (allowOrigin) {
    response.headers.set("Access-Control-Allow-Origin", allowOrigin);
  }
  if (allowOrigin && allowOrigin !== "*") {
    response.headers.set("Access-Control-Allow-Credentials", "true");
    response.headers.set("Vary", "Origin");
  }
  response.headers.set(
    "Access-Control-Allow-Methods",
    "GET, POST, PATCH, DELETE, OPTIONS"
  );
  response.headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, x-api-key, x-friday-api-key, x-user-id, x-user-email, x-user-name, x-user-role, x-user-role-id"
  );
  response.headers.set(
    "Access-Control-Expose-Headers",
    "Content-Disposition, Content-Type"
  );
  response.headers.set("Access-Control-Max-Age", "86400");
  return response;
}

function getConfiguredApiKey(): string | undefined {
  const key =
    process.env.FRIDAY_INTERNAL_API_KEY?.trim() ||
    process.env.EXTERNAL_API_KEY?.trim();
  return key || undefined;
}

function extractIncomingApiKey(request: NextRequest): string | undefined {
  const key =
    request.headers.get("x-friday-api-key")?.trim() ||
    request.headers.get("x-api-key")?.trim() ||
    request.headers
      .get("authorization")
      ?.replace(/^Bearer\s+/i, "")
      .trim();
  return key || undefined;
}

export function middleware(request: NextRequest) {
  if (request.method === "OPTIONS") {
    const preflight = new NextResponse(null, { status: 204 });
    return applyCorsHeaders(preflight, request);
  }

  const configuredKey = getConfiguredApiKey();
  const incomingKey = extractIncomingApiKey(request);
  const requestOrigin = request.headers.get("origin")?.trim();
  const isCrossOrigin = Boolean(
    requestOrigin && normalizeOrigin(requestOrigin) !== request.nextUrl.origin
  );

  // Enforce FRIDAY_INTERNAL_API_KEY for external / cross-origin calls when configured
  if (configuredKey && (incomingKey !== undefined || isCrossOrigin)) {
    if (!incomingKey || incomingKey !== configuredKey) {
      const unauthorized = NextResponse.json(
        {
          success: false,
          error: "Unauthorized",
          message: "Invalid or missing FRIDAY_INTERNAL_API_KEY.",
        },
        { status: 401 }
      );
      return applyCorsHeaders(unauthorized, request);
    }
  }

  const response = NextResponse.next();
  return applyCorsHeaders(response, request);
}

export const config = {
  matcher: "/api/:path*",
};
