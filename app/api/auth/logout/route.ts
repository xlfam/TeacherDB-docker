import { NextResponse } from "next/server";
import { requestIsSecure, sessionCookieOptions, SESSION_COOKIE } from "../../../../lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const response = new NextResponse(null, { status: 303, headers: { location: "/login", "cache-control": "no-store" } });
  response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(requestIsSecure(request)), maxAge: 0 });
  return response;
}
