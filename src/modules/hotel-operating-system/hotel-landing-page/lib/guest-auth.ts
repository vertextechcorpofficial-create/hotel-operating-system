import {
  createHmac,
  randomBytes,
  randomInt,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import nodemailer from "nodemailer";

export const GUEST_COOKIE_NAME = "hos_guest_session";
export const GUEST_TRUSTED_COOKIE_NAME = "hos_guest_trusted_device";
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const TRUSTED_DEVICE_TTL_SECONDS = 30 * 24 * 60 * 60;
const OTP_TTL_SECONDS = 10 * 60;

export type GuestOtpPurpose = "signup_verify" | "login_2fa";

export interface GuestOtpChallengePayload {
  accountId: number;
  email: string;
  name: string;
  purpose: GuestOtpPurpose;
  rememberMe?: boolean;
  otpHash: string;
  iat: number;
  exp: number;
}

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

function signData(dataB64: string): string {
  return createHmac("sha256", getSigningSecret())
    .update(dataB64)
    .digest("base64url");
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
  return `${data}.${signData(data)}`;
}

export function verifyGuestSession(token: string): {
  accountId: number;
  email: string;
  name: string;
} | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = signData(data);
  try {
    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(
      Buffer.from(data, "base64url").toString("utf8")
    ) as { accountId?: number; email?: string; name?: string; exp?: number };
    if (
      !decoded?.email ||
      !decoded?.exp ||
      Math.floor(Date.now() / 1000) > decoded.exp
    ) {
      return null;
    }
    return {
      accountId: Number(decoded.accountId) || 0,
      email: decoded.email,
      name: decoded.name || decoded.email,
    };
  } catch {
    return null;
  }
}

export function signTrustedDeviceToken(accountId: number, email: string): string {
  const exp = Math.floor(Date.now() / 1000) + TRUSTED_DEVICE_TTL_SECONDS;
  const data = Buffer.from(
    JSON.stringify({ accountId, email: email.toLowerCase(), exp }),
    "utf8"
  ).toString("base64url");
  return `${data}.${signData(data)}`;
}

export function verifyTrustedDeviceToken(
  token: string,
  accountId: number,
  email: string
): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [data, sig] = parts;
  const expectedSig = signData(data);
  try {
    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
    const decoded = JSON.parse(
      Buffer.from(data, "base64url").toString("utf8")
    ) as { accountId?: number; email?: string; exp?: number };
    if (
      decoded.accountId !== accountId ||
      decoded.email !== email.toLowerCase() ||
      !decoded.exp ||
      Math.floor(Date.now() / 1000) > decoded.exp
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function computeOtpDigest(
  accountId: number,
  email: string,
  purpose: GuestOtpPurpose,
  code: string
): string {
  return createHmac("sha256", getSigningSecret())
    .update(`${accountId}:${email}:${purpose}:${code}`)
    .digest("hex");
}

export function createGuestOtpChallenge(input: {
  accountId: number;
  email: string;
  name: string;
  purpose: GuestOtpPurpose;
  rememberMe?: boolean;
}): { code: string; challengeToken: string } {
  const code = String(randomInt(100000, 1000000));
  const iat = Math.floor(Date.now() / 1000);
  const payload: GuestOtpChallengePayload = {
    accountId: input.accountId,
    email: input.email,
    name: input.name,
    purpose: input.purpose,
    rememberMe: Boolean(input.rememberMe),
    otpHash: computeOtpDigest(input.accountId, input.email, input.purpose, code),
    iat,
    exp: iat + OTP_TTL_SECONDS,
  };
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  return { code, challengeToken: `${data}.${signData(data)}` };
}

export function parseGuestOtpChallenge(
  token: string
): { ok: true; payload: GuestOtpChallengePayload } | { ok: false; error: string } {
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { ok: false, error: "Invalid verification token." };
  }
  const [data, sig] = parts;
  const expectedSig = signData(data);
  try {
    const sigBuf = Buffer.from(sig, "utf8");
    const expBuf = Buffer.from(expectedSig, "utf8");
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      return { ok: false, error: "Verification token signature invalid." };
    }
    const decoded = JSON.parse(
      Buffer.from(data, "base64url").toString("utf8")
    ) as GuestOtpChallengePayload;
    if (!decoded?.email || !decoded?.otpHash || !decoded?.exp) {
      return { ok: false, error: "Malformed verification token." };
    }
    if (Math.floor(Date.now() / 1000) > decoded.exp) {
      return {
        ok: false,
        error: "Verification code expired. Please request a new code.",
      };
    }
    return { ok: true, payload: decoded };
  } catch {
    return { ok: false, error: "Invalid verification token." };
  }
}

export function verifyGuestOtpChallenge(
  token: string,
  code: string
): { ok: true; payload: GuestOtpChallengePayload } | { ok: false; error: string } {
  const parsed = parseGuestOtpChallenge(token);
  if (!parsed.ok) return parsed;
  const { payload } = parsed;
  const candidate = computeOtpDigest(
    payload.accountId,
    payload.email,
    payload.purpose,
    code.trim()
  );
  try {
    const a = Buffer.from(candidate, "hex");
    const b = Buffer.from(payload.otpHash, "hex");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return { ok: false, error: "Incorrect 6-digit verification code." };
    }
    return { ok: true, payload };
  } catch {
    return { ok: false, error: "Incorrect 6-digit verification code." };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendGuestOtpEmail(input: {
  toEmail: string;
  guestName: string;
  code: string;
  purpose: GuestOtpPurpose;
}): Promise<{ sent: boolean }> {
  const smtpUser =
    process.env.GMAIL_USER || process.env.MAIL_USER || process.env.SMTP_USER;
  const smtpPass =
    process.env.GMAIL_APP_PASSWORD ||
    process.env.MAIL_PASS ||
    process.env.SMTP_PASSWORD;
  if (!smtpUser || !smtpPass) {
    return { sent: false };
  }

  const smtpHost =
    process.env.MAIL_HOST || process.env.SMTP_HOST || "smtp.gmail.com";
  const smtpPort = Number(process.env.MAIL_PORT || process.env.SMTP_PORT || 465);
  const fromEmail =
    process.env.MAIL_FROM_EMAIL || process.env.EMAIL_FROM || smtpUser;
  const fromName = process.env.MAIL_FROM_NAME || "Manila Bayfront Hotel";

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    auth: { user: smtpUser, pass: smtpPass },
  });

  const isSignup = input.purpose === "signup_verify";
  const subject = isSignup
    ? "Verify your Manila Bayfront Guest Account"
    : "Your Manila Bayfront Sign-In 2FA Code";
  const heading = isSignup
    ? "Email Verification Code"
    : "Two-Factor Sign-In Code";

  try {
    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: input.toEmail,
      subject,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e4e4e7; border-radius: 12px;">
          <h2 style="margin: 0 0 8px; color: #09090b;">${heading}</h2>
          <p style="margin: 0 0 16px; color: #52525b; font-size: 14px;">
            Hello ${escapeHtml(input.guestName)}, use the 6-digit code below to continue. This code expires in 10 minutes.
          </p>
          <div style="background: #f4f4f5; border-radius: 8px; padding: 16px; text-align: center; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #09090b;">
            ${escapeHtml(input.code)}
          </div>
          <p style="margin: 16px 0 0; color: #71717a; font-size: 12px;">
            If you did not request this code, you can safely ignore this email.
          </p>
        </div>
      `,
    });
    return { sent: true };
  } catch (err) {
    console.warn("[Guest OTP Email] Send failed:", err);
    return { sent: false };
  }
}
