import { NextRequest, NextResponse } from "next/server";

const DEFAULT_KM_RATE = Number(process.env.NEXT_PUBLIC_DEFAULT_KM_RATE) || 0.6;

// Haversine formula fallback with Malaysian road factor (1.28x)
function calculateHaversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const straightLineDistance = R * c;
  // Apply typical Malaysian road tortuosity/curvature factor
  return Math.round(straightLineDistance * 1.28 * 10) / 10;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      originLng,
      originLat,
      destLng,
      destLat,
      isRoundTrip = false,
      ratePerKm = DEFAULT_KM_RATE,
    } = body;

    const oLng = parseFloat(originLng);
    const oLat = parseFloat(originLat);
    const dLng = parseFloat(destLng);
    const dLat = parseFloat(destLat);

    if (isNaN(oLng) || isNaN(oLat) || isNaN(dLng) || isNaN(dLat)) {
      return NextResponse.json(
        { error: "Invalid coordinates provided for origin or destination" },
        { status: 400 }
      );
    }

    const rate = typeof ratePerKm === "number" && ratePerKm > 0 ? ratePerKm : DEFAULT_KM_RATE;

    let oneWayDistanceKm = 0;
    let durationMinutes = 0;
    let routingSource = "OSRM";

    try {
      // OSRM requires: {longitude},{latitude};{longitude},{latitude}
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${oLng},${oLat};${dLng},${dLat}?overview=false`;
      
      const osrmResponse = await fetch(osrmUrl, {
        headers: {
          "User-Agent": "ProjectPayback-MalaysiaExpenseApp/1.0",
        },
      });

      if (osrmResponse.ok) {
        const data = await osrmResponse.json();
        if (data.code === "Ok" && data.routes && data.routes.length > 0) {
          const route = data.routes[0];
          const distanceMeters = route.distance; // meters
          oneWayDistanceKm = Math.round((distanceMeters / 1000) * 10) / 10;
          durationMinutes = Math.round((route.duration || 0) / 60);
        } else {
          throw new Error("No route found in OSRM response");
        }
      } else {
        throw new Error(`OSRM HTTP error: ${osrmResponse.status}`);
      }
    } catch (osrmError) {
      console.warn("OSRM routing unavailable, using Haversine road estimation:", osrmError);
      routingSource = "Estimated Road Network (Haversine)";
      oneWayDistanceKm = calculateHaversineDistanceKm(oLat, oLng, dLat, dLng);
      durationMinutes = Math.round((oneWayDistanceKm / 45) * 60); // approx 45 km/h urban speed
    }

    // Multiply by 2 if round trip
    const multiplier = isRoundTrip ? 2 : 1;
    const totalDistanceKm = Math.round(oneWayDistanceKm * multiplier * 10) / 10;

    // Server-side financial verification
    const totalAmount = Math.round(totalDistanceKm * rate * 100) / 100;

    return NextResponse.json({
      success: true,
      oneWayDistanceKm,
      distanceKm: totalDistanceKm,
      isRoundTrip: Boolean(isRoundTrip),
      ratePerKm: rate,
      totalAmount,
      durationMinutes: durationMinutes * multiplier,
      routingSource,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Distance calculation error:", error);
    return NextResponse.json(
      { error: "Server failed to calculate driving distance", details: message },
      { status: 500 }
    );
  }
}

