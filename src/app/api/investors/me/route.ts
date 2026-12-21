import { NextResponse } from "next/server";
import { loadMyStanding } from "@/lib/investors/mine";
import { isSnaptradeConfigured } from "@/lib/snaptrade/client";
import { describeError } from "@/lib/snaptrade/errors";
import { checkOwner } from "@/lib/snaptrade/owner";
import type { APIError } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GET /api/investors/me — your own returns, for the Top investors table (owner only). */
export async function GET() {
  const owner = await checkOwner();
  if (!owner.ok) {
    const error: APIError = { error: owner.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN", message: owner.message };
    return NextResponse.json(error, { status: owner.status });
  }
  if (!isSnaptradeConfigured()) {
    const error: APIError = { error: "NOT_CONFIGURED", message: "Brokerage isn't connected" };
    return NextResponse.json(error, { status: 404 });
  }
  try {
    const standing = await loadMyStanding();
    if (!standing) {
      const error: APIError = { error: "NO_HISTORY", message: "Not enough account history yet" };
      return NextResponse.json(error, { status: 404 });
    }
    return NextResponse.json(standing);
  } catch (err) {
    console.error("Your standing on Top investors failed:", describeError(err));
    const error: APIError = { error: "STANDING_FAILED", message: "Couldn't work out your returns" };
    return NextResponse.json(error, { status: 502 });
  }
}
