import { NextResponse } from "next/server";
import { z } from "zod";
import {
  GUEST_COOKIE_NAME,
  containsUnsafeMarkup,
  hashGuestPassword,
  isValidGuestName,
  signGuestSession,
} from "@/modules/hotel-operating-system/hotel-landing-page/lib/guest-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || process.env.API_BASE_URL || "";

const signupBodySchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required.").max(80),
    lastName: z.string().trim().min(1, "Last name is required.").max(80),
    email: z.string().trim().email("Enter a valid email address.").max(160),
    phone: z
      .string()
      .trim()
      .regex(
        /^(?:\+63)?\d{10,11}$/,
        "Contact number must be 10–11 digits (e.g. +63 9084505932)."
      ),
    password: z
      .string()
      .min(8, "At least 8 characters required.")
      .max(128)
      .regex(/[A-Z]/, "Add an uppercase letter.")
      .regex(/[a-z]/, "Add a lowercase letter.")
      .regex(/[0-9]/, "Add a number.")
      .regex(/[^A-Za-z0-9]/, "Add a special character."),
    confirmPassword: z.string().max(128),
    acceptedTerms: z.literal(true, {
      message: "Please accept the guest terms to continue.",
    }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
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
      { error: "Guest registration service is not configured." },
      { status: 500 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = signupBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    const flat = parsed.error.flatten().fieldErrors;
    const firstErr =
      Object.values(flat).flat()[0] || "Invalid sign-up details.";
    return NextResponse.json(
      { error: firstErr, fieldErrors: flat },
      { status: 400 }
    );
  }

  const { firstName, lastName, phone, password } = parsed.data;
  const email = parsed.data.email.toLowerCase();

  if (!isValidGuestName(firstName)) {
    return NextResponse.json(
      { error: "Enter a valid first name without HTML or URLs." },
      { status: 400 }
    );
  }
  if (!isValidGuestName(lastName)) {
    return NextResponse.json(
      { error: "Enter a valid last name without HTML or URLs." },
      { status: 400 }
    );
  }
  if (containsUnsafeMarkup(email) || containsUnsafeMarkup(phone)) {
    return NextResponse.json(
      { error: "Invalid characters detected in form input." },
      { status: 400 }
    );
  }

  const headers = getDirectusHeaders();

  try {
    const existingRes = await fetch(
      `${API_BASE_URL}/items/guest_accounts_hos?filter=${encodeURIComponent(
        JSON.stringify({ email: { _eq: email } })
      )}&fields=id&limit=1`,
      { headers, cache: "no-store", signal: AbortSignal.timeout(5000) }
    );
    if (!existingRes.ok) {
      return NextResponse.json(
        { error: "Unable to verify email availability." },
        { status: 502 }
      );
    }
    const existingJson = (await existingRes.json()) as {
      data?: Array<{ id: number }>;
    };
    if (existingJson.data && existingJson.data.length > 0) {
      return NextResponse.json(
        {
          error:
            "An account with this email already exists. Please sign in instead.",
        },
        { status: 409 }
      );
    }

    const passwordHash = hashGuestPassword(password);
    const fullName = `${firstName} ${lastName}`.trim().slice(0, 80);

    const createAccRes = await fetch(
      `${API_BASE_URL}/items/guest_accounts_hos`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          username: fullName,
          email,
          password: passwordHash,
          contact_number: phone,
          is_email_verified: 0,
        }),
        signal: AbortSignal.timeout(5000),
      }
    );

    if (!createAccRes.ok) {
      return NextResponse.json(
        { error: "Failed to create guest account." },
        { status: 502 }
      );
    }

    const createdAccJson = (await createAccRes.json()) as {
      data?: { id?: number };
    };
    const accountId = Number(createdAccJson.data?.id);

    if (Number.isFinite(accountId) && accountId > 0) {
      const existingGuestRes = await fetch(
        `${API_BASE_URL}/items/guests_hos?filter=${encodeURIComponent(
          JSON.stringify({ email: { _eq: email } })
        )}&fields=id&limit=1`,
        { headers, cache: "no-store", signal: AbortSignal.timeout(4000) }
      ).catch(() => null);

      const existingGuestJson = existingGuestRes?.ok
        ? ((await existingGuestRes.json()) as { data?: Array<{ id: number }> })
        : null;
      const existingGuestId = existingGuestJson?.data?.[0]?.id;

      if (existingGuestId) {
        await fetch(`${API_BASE_URL}/items/guests_hos/${existingGuestId}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            account_id: accountId,
            first_name: firstName,
            last_name: lastName,
            contact_number: phone,
          }),
          signal: AbortSignal.timeout(4000),
        }).catch(() => { });
      } else {
        await fetch(`${API_BASE_URL}/items/guests_hos`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            account_id: accountId,
            first_name: firstName,
            last_name: lastName,
            email,
            contact_number: phone,
          }),
          signal: AbortSignal.timeout(4000),
        }).catch(() => { });
      }
    }

    const sessionToken = signGuestSession({
      accountId: Number.isFinite(accountId) ? accountId : 0,
      email,
      name: fullName,
    });

    const response = NextResponse.json(
      {
        success: true,
        guest: {
          id: Number.isFinite(accountId) ? accountId : null,
          email,
          firstName,
          lastName,
        },
      },
      { status: 201 }
    );

    response.cookies.set(GUEST_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    return response;
  } catch (err) {
    console.error("[Guest Sign-Up] Error:", err);
    return NextResponse.json(
      { error: "Unable to complete registration right now." },
      { status: 500 }
    );
  }
}
