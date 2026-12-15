import { NextRequest, NextResponse } from "next/server";
import { GeocodeResult } from "@/lib/types";

// In-memory cache to prevent redundant queries and strictly comply with OSM fair-use policies
const cache = new Map<string, { data: GeocodeResult[]; expiry: number }>();
const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes cache

// Configurable, fully descriptive User-Agent complying with OpenStreetMap Nominatim Usage Policy:
// Format: <AppName>/<Version> (<WebsiteUrl>; <ContactEmail>)
const NOMINATIM_USER_AGENT =
  process.env.NOMINATIM_USER_AGENT ||
  "PaybackMY-ExpenseApp/1.0.0 (https://projectpayback.my; admin@projectpayback.my)";

const NOMINATIM_CONTACT_EMAIL =
  process.env.NOMINATIM_EMAIL || "admin@projectpayback.my";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim();

  if (!query || query.length < 2) {
    return NextResponse.json([]);
  }

  const cacheKey = query.toLowerCase();
  const cached = cache.get(cacheKey);
  if (cached && cached.expiry > Date.now()) {
    return NextResponse.json(cached.data);
  }

  try {
    // Restricted to Malaysia (countrycodes=my) with contact email query param per Nominatim guidelines
    const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=my&addressdetails=1&limit=8&email=${encodeURIComponent(
      NOMINATIM_CONTACT_EMAIL
    )}&q=${encodeURIComponent(query)}`;

    const response = await fetch(nominatimUrl, {
      method: "GET",
      headers: {
        "User-Agent": NOMINATIM_USER_AGENT,
        "Accept": "application/json",
        "Accept-Language": "en-MY,ms-MY,en;q=0.9",
      },
    });

    if (response.status === 403) {
      console.warn(
        `[Nominatim 403 Forbidden] Request rejected. Verify User-Agent compliance: "${NOMINATIM_USER_AGENT}"`
      );
      return NextResponse.json(
        {
          error: "Nominatim access forbidden (403)",
          message:
            "OpenStreetMap Nominatim rejected the query. Please verify User-Agent or IP rate limits.",
        },
        { status: 403 }
      );
    }

    if (response.status === 429) {
      console.warn(
        "[Nominatim 429 Too Many Requests] Rate limit exceeded by client."
      );
      return NextResponse.json(
        {
          error: "Too Many Requests (429)",
          message: "Nominatim rate limit reached. Please wait a few seconds before searching again.",
        },
        { status: 429 }
      );
    }

    if (!response.ok) {
      throw new Error(`Nominatim HTTP error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();

    // Map to standardized structure
    const results: GeocodeResult[] = (data || []).map(
      (item: Record<string, unknown>) => ({
        place_id: item.place_id as number | string,
        display_name: String(item.display_name || ""),
        lat: String(item.lat || ""),
        lon: String(item.lon || ""),
        type: item.type as string | undefined,
        class: item.class as string | undefined,
        address: item.address as GeocodeResult["address"],
      })
    );

    cache.set(cacheKey, { data: results, expiry: Date.now() + CACHE_TTL_MS });

    return NextResponse.json(results);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Geocoding failed:", error);
    return NextResponse.json(
      { error: "Failed to search location in Malaysia", details: message },
      { status: 500 }
    );
  }
}
