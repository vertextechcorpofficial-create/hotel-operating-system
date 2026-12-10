import { readFile } from "node:fs/promises";
import path from "node:path";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { COOKIE_NAME, decodeJwtPayload } from "@/lib/auth-utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Serves the module screen to logged-in staff only. */
export async function GET() {
    const token = (await cookies()).get(COOKIE_NAME)?.value;
    const payload = token ? decodeJwtPayload(token) : null;
    const expired = typeof payload?.exp === "number" && payload.exp * 1000 < Date.now();
    if (!payload?.sub || expired) {
        return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const html = await readFile(
        path.join(process.cwd(), "src/modules/hotel-operating-system/rfid-access-control/rfid-app.html"),
        "utf8",
    );
    return new NextResponse(html, {
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
}
