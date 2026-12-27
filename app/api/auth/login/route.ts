import { NextResponse } from "next/server";
import {
  createSessionToken,
  loginEnabled,
  requestIsSecure,
  sessionCookieOptions,
  SESSION_COOKIE,
  verifyCredentials,
} from "../../../../lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!loginEnabled()) {
    return NextResponse.json({ error: "当前未启用账号密码登录" }, { status: 400, headers: { "cache-control": "no-store" } });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400, headers: { "cache-control": "no-store" } });
  }

  const { username, password } = (body ?? {}) as { username?: unknown; password?: unknown };
  if (typeof username !== "string" || typeof password !== "string" || !username.trim() || !password) {
    return NextResponse.json({ error: "请输入账号和密码" }, { status: 400, headers: { "cache-control": "no-store" } });
  }
  if (!verifyCredentials(username.trim(), password)) {
    return NextResponse.json({ error: "账号或密码错误" }, { status: 401, headers: { "cache-control": "no-store" } });
  }

  const response = NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  response.cookies.set(SESSION_COOKIE, createSessionToken(), sessionCookieOptions(requestIsSecure(request)));
  return response;
}
