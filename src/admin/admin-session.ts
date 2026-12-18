import { createHmac, timingSafeEqual } from 'node:crypto';

const SESSION_COOKIE = 'darklight_admin_session';
const SESSION_TTL_SECONDS = 8 * 60 * 60;

function signingKey(): string {
  return createHmac('sha256', process.env.ADMIN_PASSWORD || '')
    .update(process.env.ADMIN_USERNAME || '')
    .digest('hex');
}

export function createAdminSessionToken(now = Date.now()): string {
  const expiresAt = Math.floor(now / 1000) + SESSION_TTL_SECONDS;
  const payload = String(expiresAt);
  const signature = createHmac('sha256', signingKey()).update(payload).digest('hex');
  return `${payload}.${signature}`;
}

export function isValidAdminSessionToken(token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const [payload, suppliedSignature, extra] = token.split('.');
  if (!payload || !suppliedSignature || extra !== undefined) return false;
  const expiresAt = Number(payload);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(now / 1000)) return false;
  const expected = createHmac('sha256', signingKey()).update(payload).digest('hex');
  const supplied = Buffer.from(suppliedSignature);
  const actual = Buffer.from(expected);
  return supplied.length === actual.length && timingSafeEqual(supplied, actual);
}

export function readAdminSessionCookie(cookieHeader: string | undefined): string | undefined {
  if (!cookieHeader) return undefined;
  const prefix = `${SESSION_COOKIE}=`;
  const entry = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : undefined;
}

export function adminSessionCookie(token: string, secure: boolean): string {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${secure ? '; Secure' : ''}`;
}

export function clearAdminSessionCookie(secure: boolean): string {
  return `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
}
