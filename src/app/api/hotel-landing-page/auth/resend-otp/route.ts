import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createGuestOtpChallenge,
  parseGuestOtpChallenge,
  sendGuestOtpEmail,
} from "@/modules/hotel-operating-system/hotel-landing-page/lib/guest-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const resendSchema = z.object({
  challengeToken: z.string().min(10).max(2048),
});

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = resendSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid verification session." },
      { status: 400 }
    );
  }

  const check = parseGuestOtpChallenge(parsed.data.challengeToken);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  const { payload } = check;
  const nowSec = Math.floor(Date.now() / 1000);
  const elapsed = nowSec - payload.iat;
  if (elapsed < 30) {
    return NextResponse.json(
      {
        error: `Please wait ${30 - elapsed}s before requesting another code.`,
      },
      { status: 429 }
    );
  }

  const { code, challengeToken } = createGuestOtpChallenge({
    accountId: payload.accountId,
    email: payload.email,
    name: payload.name,
    purpose: payload.purpose,
    rememberMe: payload.rememberMe,
  });

  const emailRes = await sendGuestOtpEmail({
    toEmail: payload.email,
    guestName: payload.name,
    code,
    purpose: payload.purpose,
  });

  return NextResponse.json({
    success: true,
    challengeToken,
    emailSent: emailRes.sent,
  });
}

