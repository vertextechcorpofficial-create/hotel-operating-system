import { NextResponse } from "next/server";
import { z } from "zod";
import {
  GUEST_COOKIE_NAME,
  containsUnsafeMarkup,
  signGuestSession,
  verifyGuestPassword,
} from "@/modules/hotel-operating-system/hotel-landing-page/lib/guest-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || process.env.API_BASE_URL || "";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(160),
  password: z.string().min(1, "Password is required.").max(128),
});

function getDirectusHeaders(): Record<string, string> {
  const token = process.env.DIRECTUS_STATIC_TOKEN || "";
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function POST(request: Request) {
  if (!API_BASE_URL) {
    return NextResponse.json(
      { error: "Guest authentication service is not configured." },
      { status: 500 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid email and password." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const { password } = parsed.data;
  if (containsUnsafeMarkup(email)) {
    return NextResponse.json(
      { error: "Invalid characters detected." },
      { status: 400 }
    );
  }

  const headers = getDirectusHeaders();

  try {
    const res = await fetch(
      `${API_BASE_URL}/items/guest_accounts_hos?filter=${encodeURIComponent(
        JSON.stringify({ email: { _eq: email } })
      )}&fields=id,username,email,password&limit=1`,
      { headers, cache: "no-store", signal: AbortSignal.timeout(5000) }
    );
    if (!res.ok) {
      return NextResponse.json(
        { error: "Unable to verify credentials right now." },
        { status: 502 }
      );
    }

    const json = (await res.json()) as {
      data?: Array<{
        id: number;
        username?: string;
        email?: string;
        password?: string;
      }>;
    };
    const account = json.data?.[0];
    if (!account || !account.password || !verifyGuestPassword(password, account.password)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const name = account.username || account.email || "Guest";
    const sessionToken = signGuestSession({
      accountId: account.id,
      email,
      name,
    });

    const response = NextResponse.json({
      success: true,
      guest: {
        id: account.id,
        email,
        name,
      },
    });

    response.cookies.set(GUEST_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    return response;
  } catch (err) {
    console.error("[Guest Login] Error:", err);
    return NextResponse.json(
      { error: "Unable to sign in right now." },
      { status: 500 }
    );
  }
}
