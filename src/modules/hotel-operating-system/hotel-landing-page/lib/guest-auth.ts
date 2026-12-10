import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const GUEST_COOKIE_NAME = "hos_guest_session";
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export function containsUnsafeMarkup(value: string): boolean {
  if (/[\x00-\x1f\x7f]/.test(value)) return true;
  if (/[<>]/.test(value)) return true;
  if (/\b(?:javascript|vbscript|data):/i.test(value)) return true;
  return false;
}

export function isValidGuestName(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > 80) return false;
  if (containsUnsafeMarkup(trimmed)) return false;
  if (/https?:\/\/|www\./i.test(trimmed)) return false;
  const letters = trimmed.match(/[A-Za-z]/g) || [];
  if (letters.length < 1) return false;
  if (/^\d+$/.test(trimmed.replace(/[\s\-'.]/g, ""))) return false;
  return true;
}

export function hashGuestPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyGuestPassword(password: string, stored: string): boolean {
  if (!stored || !stored.startsWith("scrypt$")) return false;
  const parts = stored.split("$");
  if (parts.length !== 3) return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const derived = scryptSync(password, salt, 64);
    const expected = Buffer.from(hashHex, "hex");
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function getSigningSecret(): string {
  return (
    process.env.GUEST_SESSION_SECRET ||
    process.env.DIRECTUS_STATIC_TOKEN ||
    "hos-guest-local-session-secret"
  );
}

export function signGuestSession(payload: {
  accountId: number;
  email: string;
  name: string;
}): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const data = Buffer.from(
    JSON.stringify({ ...payload, exp }),
    "utf8"
  ).toString("base64url");
  const sig = createHmac("sha256", getSigningSecret())
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}
