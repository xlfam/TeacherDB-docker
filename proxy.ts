import { NextRequest, NextResponse } from "next/server";
import { loginEnabled, safeNextPath, sessionFromCookieHeader } from "./lib/auth";

const PUBLIC_API_PATHS = new Set(["/api/health", "/api/ready"]);
const PRINT_PAGE_PATH = /^\/papers\/[^/]+\/print$/;

function isPublicPath(pathname: string): boolean {
  return pathname === "/login" || pathname.startsWith("/api/auth/") || PUBLIC_API_PATHS.has(pathname) || PRINT_PAGE_PATH.test(pathname);
}

export function proxy(request: NextRequest) {
  if (!loginEnabled()) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  const session = sessionFromCookieHeader(request.headers.get("cookie"));

  if (pathname === "/login") {
    if (!session) return NextResponse.next();
    return NextResponse.redirect(new URL(safeNextPath(request.nextUrl.searchParams.get("next")), request.url));
  }

  if (isPublicPath(pathname)) return NextResponse.next();

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "请先登录", code: "unauthenticated" }, { status: 401, headers: { "cache-control": "no-store" } });
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  const headers = new Headers(request.headers);
  headers.set("oai-authenticated-user-id", "local-demo");
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon\\.svg|og-cover\\.png).*)"],
};
