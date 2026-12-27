import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "teacherdb-session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

type SessionClaims = {
  sub: string;
  exp: number;
};

/** 简单账号登录只在本地部署模式、且配置了密码时启用。 */
export function loginEnabled(): boolean {
  return process.env.JIANTI_DEPLOYMENT_MODE !== "remote" && Boolean(process.env.JIANTI_AUTH_PASSWORD?.trim());
}

export function configuredUsername(): string {
  return process.env.JIANTI_AUTH_USERNAME?.trim() || "admin";
}

/** 防止登录后的 next 参数被用作开放重定向。 */
export function safeNextPath(value: string | string[] | undefined | null): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || /[\u0000-\u001f]/.test(raw)) return "/";
  if (raw === "/login" || raw.startsWith("/login?") || raw.startsWith("/login#") || raw.startsWith("/login/")) return "/";
  return raw;
}

function compareText(left: string, right: string): boolean {
  const leftDigest = createHash("sha256").update(left).digest();
  const rightDigest = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftDigest, rightDigest);
}

function signingKey(): Buffer {
  const password = process.env.JIANTI_AUTH_PASSWORD ?? "";
  return createHash("sha256").update(`teacherdb-session:${configuredUsername()}:${password}`).digest();
}

function signPayload(payload: string): string {
  return createHmac("sha256", signingKey()).update(payload).digest("base64url");
}

export function verifyCredentials(username: string, password: string): boolean {
  if (!loginEnabled()) return false;
  const usernameOk = compareText(username, configuredUsername());
  const passwordOk = compareText(password, process.env.JIANTI_AUTH_PASSWORD ?? "");
  return usernameOk && passwordOk;
}

export function createSessionToken(nowSeconds = Math.floor(Date.now() / 1000)): string {
  const claims: SessionClaims = { sub: configuredUsername(), exp: nowSeconds + SESSION_MAX_AGE_SECONDS };
  const payload = Buffer.from(JSON.stringify(claims), "utf8").toString("base64url");
  return `${payload}.${signPayload(payload)}`;
}

export function verifySessionToken(token: string | null | undefined, nowSeconds = Math.floor(Date.now() / 1000)): SessionClaims | null {
  if (!loginEnabled() || !token || token.length > 4096) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, supplied] = parts;
  if (!payload || !supplied) return null;
  if (!compareText(supplied, signPayload(payload))) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<SessionClaims>;
    if (claims.sub !== configuredUsername() || typeof claims.exp !== "number" || !Number.isFinite(claims.exp) || claims.exp <= nowSeconds) return null;
    return { sub: claims.sub, exp: claims.exp };
  } catch {
    return null;
  }
}

export function cookieValue(cookieHeader: string | null | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    const raw = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

export function sessionFromCookieHeader(cookieHeader: string | null | undefined): SessionClaims | null {
  return verifySessionToken(cookieValue(cookieHeader, SESSION_COOKIE));
}

export function requestIsSecure(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0]?.trim().toLowerCase() === "https";
  return new URL(request.url).protocol === "https:";
}

export function sessionCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}
