import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

/**
 * Production-ready Prisma error handler
 * Maps database errors to standard HTTP status codes and user-actionable messages.
 */
export function handlePrismaError(error: unknown): NextResponse {
  console.error("[Prisma Database Error]:", error);

  // 1. Database Connection / Initialization Failure (e.g. PostgreSQL unreachable, invalid credentials)
  if (error instanceof Prisma.PrismaClientInitializationError) {
    return NextResponse.json(
      {
        success: false,
        error: "Database Connection Error",
        code: "DB_CONNECTION_ERROR",
        message:
          "Unable to establish connection with PostgreSQL database. Please ensure your PostgreSQL (Neon / Supabase) instance is accessible and DATABASE_URL is properly configured in .env.",
        details: error.message,
      },
      { status: 503 }
    );
  }

  // 2. Known Prisma Engine Request Errors
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case "P1001":
      case "P1002":
      case "P1003":
        return NextResponse.json(
          {
            success: false,
            error: "Database Unreachable",
            code: error.code,
            message:
              "Could not reach database server. Please verify your PostgreSQL host and network connectivity.",
            details: error.message,
          },
          { status: 503 }
        );

      case "P2025":
        return NextResponse.json(
          {
            success: false,
            error: "Record Not Found",
            code: error.code,
            message: "The requested claim record does not exist in the database.",
          },
          { status: 404 }
        );

      case "P2002":
        return NextResponse.json(
          {
            success: false,
            error: "Duplicate Record",
            code: error.code,
            message:
              "A record with this unique field already exists in the database.",
          },
          { status: 409 }
        );

      case "P2003":
        return NextResponse.json(
          {
            success: false,
            error: "Foreign Key Constraint Failure",
            code: error.code,
            message:
              "The referenced parent record (User or ClaimReport) does not exist.",
          },
          { status: 400 }
        );

      default:
        return NextResponse.json(
          {
            success: false,
            error: "Database Request Error",
            code: error.code,
            message: error.message,
          },
          { status: 400 }
        );
    }
  }

  // 3. Schema / Query Validation Error
  if (error instanceof Prisma.PrismaClientValidationError) {
    return NextResponse.json(
      {
        success: false,
        error: "Schema Validation Error",
        code: "VALIDATION_ERROR",
        message: "Invalid field values or types provided for database operation.",
        details: error.message,
      },
      { status: 400 }
    );
  }

  // 4. Fallback Generic Error
  const message = error instanceof Error ? error.message : "Internal Server Error";
  return NextResponse.json(
    {
      success: false,
      error: "Internal Server Error",
      code: "INTERNAL_SERVER_ERROR",
      message,
    },
    { status: 500 }
  );
}

