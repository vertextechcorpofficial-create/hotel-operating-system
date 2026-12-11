import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  GUEST_COOKIE_NAME,
  verifyGuestSession,
} from "@/modules/hotel-operating-system/hotel-landing-page/lib/guest-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(GUEST_COOKIE_NAME)?.value || "";
  const session = verifyGuestSession(token);
  if (!session) {
    return NextResponse.json({ authenticated: false, guest: null });
  }
  return NextResponse.json({
    authenticated: true,
    guest: {
      id: session.accountId,
      email: session.email,
      name: session.name,
    },
  });
}
