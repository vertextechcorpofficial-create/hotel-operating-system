import { NextResponse } from "next/server";
import { z } from "zod";
import {
  GUEST_COOKIE_NAME,
  GUEST_TRUSTED_COOKIE_NAME,
  signGuestSession,
  signTrustedDeviceToken,
  verifyGuestOtpChallenge,
} from "@/modules/hotel-operating-system/hotel-landing-page/lib/guest-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || process.env.API_BASE_URL || "";

const verifyOtpSchema = z.object({
  challengeToken: z.string().min(10).max(2048),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit verification code."),
});

function getDirectusHeaders(): Record<string, string> {
  const token = process.env.DIRECTUS_STATIC_TOKEN || "";
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = verifyOtpSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstErr =
      Object.values(parsed.error.flatten().fieldErrors).flat()[0] ||
      "Enter a valid 6-digit verification code.";
    return NextResponse.json({ error: firstErr }, { status: 400 });
  }

  const result = verifyGuestOtpChallenge(
    parsed.data.challengeToken,
    parsed.data.code
  );
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 401 });
  }

  const { accountId, email, name, purpose, rememberMe } = result.payload;

  if (purpose === "signup_verify" && API_BASE_URL && accountId > 0) {
    await fetch(`${API_BASE_URL}/items/guest_accounts_hos/${accountId}`, {
      method: "PATCH",
      headers: getDirectusHeaders(),
      body: JSON.stringify({ is_email_verified: 1 }),
      signal: AbortSignal.timeout(4000),
    }).catch((err) => console.warn("[Guest Verify] Patch verified failed:", err));
  }

  const sessionToken = signGuestSession({ accountId, email, name });
  const response = NextResponse.json({
    success: true,
    guest: { id: accountId, email, name },
  });

  response.cookies.set(GUEST_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });

  if (rememberMe) {
    const trustedToken = signTrustedDeviceToken(accountId, email);
    response.cookies.set(GUEST_TRUSTED_COOKIE_NAME, trustedToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });
  }

  return response;
}

