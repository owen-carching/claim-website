import { NextRequest, NextResponse } from "next/server";

function getAllowedOrigin(request: NextRequest): string {
  const configured = process.env.ALLOWED_ORIGINS?.trim();
  const requestOrigin = request.headers.get("origin");

  if (!configured || configured === "*") {
    return requestOrigin || "*";
  }

  const allowedList = configured
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  if (requestOrigin && allowedList.includes(requestOrigin)) {
    return requestOrigin;
  }

  return allowedList[0] || "*";
}

function applyCorsHeaders(
  response: NextResponse,
  request: NextRequest
): NextResponse {
  const origin = getAllowedOrigin(request);
  response.headers.set("Access-Control-Allow-Origin", origin);
  response.headers.set(
    "Access-Control-Allow-Methods",
    "GET, POST, PATCH, DELETE, OPTIONS"
  );
  response.headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, x-api-key, x-user-email, x-user-name, x-user-role"
  );
  response.headers.set("Access-Control-Max-Age", "86400");
  if (origin !== "*") {
    response.headers.set("Vary", "Origin");
  }
  return response;
}

export function middleware(request: NextRequest) {
  if (request.method === "OPTIONS") {
    const preflight = new NextResponse(null, { status: 204 });
    return applyCorsHeaders(preflight, request);
  }

  const response = NextResponse.next();
  return applyCorsHeaders(response, request);
}

export const config = {
  matcher: "/api/:path*",
};
