import { NextResponse } from "next/server";
import { z } from "zod";
import {
  validatePortalCredentials,
  validatePortalNotes,
} from "@/modules/hotel-operating-system/qr-checkin/lib/qr-engine";
import {
  getAuthActor,
  getManilaTimeLabel,
  getQrFallbackStore,
  getQrWorkspace,
  persistDirectusPortalTicket,
  pushQrAuditLog,
  sendQrVoucherEmail,
  syncDirectusTokenRecord,
} from "@/modules/hotel-operating-system/qr-checkin/lib/qr-store";
import type { PortalDispatchTicket } from "@/modules/hotel-operating-system/qr-checkin/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("lookup"),
    query: z.string().trim().min(2).max(80),
    viaScan: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("resend_voucher"),
    reservationId: z.string().trim().min(2).max(60),
  }),
  z.object({
    action: z.literal("portal_auth"),
    roomNumber: z.string().trim().min(1).max(20),
    credential: z.string().trim().min(1).max(80),
  }),
  z.object({
    action: z.literal("submit_portal_ticket"),
    roomNumber: z.string().trim().min(1).max(20),
    dept: z.enum(["Housekeeping", "Maintenance"]),
    category: z.string().trim().min(2).max(80),
    urgency: z.enum(["Standard", "High"]).default("Standard"),
    notes: z.string().trim().min(3).max(240),
  }),
  z.object({
    action: z.literal("log_audit"),
    type: z.string().trim().min(2).max(60),
    details: z.string().trim().min(2).max(300),
  }),
]);

export async function GET() {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspace = await getQrWorkspace(auth.token);
  return NextResponse.json({ success: true, data: workspace });
}

export async function POST(request: Request) {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    const firstErr =
      Object.values(parsed.error.flatten().fieldErrors).flat()[0] ||
      "Invalid request payload.";
    return NextResponse.json({ error: firstErr }, { status: 400 });
  }

  const input = parsed.data;
  const store = getQrFallbackStore();

  if (input.action === "lookup") {
    const q = input.query.toLowerCase();
    const res = store.reservations.find(
      (r) => r.id.toLowerCase() === q || r.qrToken.toLowerCase() === q
    );
    if (!res) {
      pushQrAuditLog(
        "Lookup Failed",
        `No reservation matched "${input.query}".`,
        auth.actorName
      );
      return NextResponse.json(
        { error: `No reservation found for "${input.query}".` },
        { status: 404 }
      );
    }

    if (res.status === "Confirmed/Arriving" && res.expressStep === "QR Issued") {
      res.expressStep = "Scanned at Desk";
      await syncDirectusTokenRecord(res, auth.actorName, auth.token);
    }

    pushQrAuditLog(
      input.viaScan ? "QR Scanned" : "Manual Lookup",
      `Loaded ${res.guestName} (${res.id}) via ${
        input.viaScan ? "Camera Scanner" : "Manual Lookup"
      }.`,
      auth.actorName
    );

    const workspace = await getQrWorkspace(auth.token);
    return NextResponse.json({
      success: true,
      reservationId: res.id,
      data: workspace,
    });
  }

  if (input.action === "resend_voucher") {
    const res = store.reservations.find((r) => r.id === input.reservationId);
    if (!res) {
      return NextResponse.json(
        { error: "Reservation not found." },
        { status: 404 }
      );
    }
    const mailResult = await sendQrVoucherEmail(res);
    pushQrAuditLog(
      "Nodemailer",
      `Dispatched signed QR voucher for ${res.id} (${mailResult.mode}).`,
      auth.actorName
    );
    const workspace = await getQrWorkspace(auth.token);
    return NextResponse.json({
      success: true,
      message: mailResult.message,
      data: workspace,
    });
  }

  if (input.action === "portal_auth") {
    const res =
      store.reservations.find(
        (r) => r.assignedRoom === input.roomNumber && r.status === "Checked In"
      ) ??
      store.reservations.find((r) => r.assignedRoom === input.roomNumber);
    const check = validatePortalCredentials(res, input.credential);
    if (!check.ok) {
      pushQrAuditLog(
        "Portal Auth Failed",
        `Failed verification attempt on Room ${input.roomNumber} portal.`,
        "Unverified Client"
      );
      const workspace = await getQrWorkspace(auth.token);
      return NextResponse.json(
        { error: check.error || "Invalid credentials.", data: workspace },
        { status: 401 }
      );
    }

    pushQrAuditLog(
      "Portal Auth",
      `Verified guest access to Room ${input.roomNumber} portal.`,
      `Room ${input.roomNumber} Guest`
    );
    const workspace = await getQrWorkspace(auth.token);
    return NextResponse.json({ success: true, data: workspace });
  }

  if (input.action === "submit_portal_ticket") {
    const notesCheck = validatePortalNotes(input.notes);
    if (!notesCheck.ok) {
      return NextResponse.json(
        { error: notesCheck.error || "Invalid request notes." },
        { status: 400 }
      );
    }
    const res = store.reservations.find(
      (r) => r.assignedRoom === input.roomNumber && r.status === "Checked In"
    );
    if (!res) {
      return NextResponse.json(
        {
          error:
            "Only checked-in rooms can submit active in-room portal requests.",
        },
        { status: 403 }
      );
    }

    const ticket: PortalDispatchTicket = {
      id: `TKT-${903 + store.dispatchTickets.length}`,
      reservationId: res.id,
      room: input.roomNumber,
      guestName: res.guestName,
      dept: input.dept,
      category: input.category,
      urgency: input.urgency,
      notes: input.notes.trim(),
      status: "Submitted",
      time: getManilaTimeLabel(),
    };

    store.dispatchTickets.unshift(ticket);
    const matchedRoom = store.roomsInventory.find(
      (rm) => rm.number === input.roomNumber
    );
    await persistDirectusPortalTicket(ticket, matchedRoom?.id, auth.token);
    pushQrAuditLog(
      "Portal Ticket",
      `Room ${input.roomNumber} (${res.guestName}) submitted ${input.dept} request (${input.category}) [${ticket.id}].`,
      `Room ${input.roomNumber} Guest`
    );

    const workspace = await getQrWorkspace(auth.token);
    return NextResponse.json(
      { success: true, ticket, data: workspace },
      { status: 201 }
    );
  }

  pushQrAuditLog(input.type, input.details, auth.actorName);
  const workspace = await getQrWorkspace(auth.token);
  return NextResponse.json({ success: true, data: workspace });
}
