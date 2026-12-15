import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  applyConfidentialityShieldToWatchlist,
  canAuthorizeManagerActions,
  computeVisitorStatus,
} from "@/modules/hotel-operating-system/security-incidents/lib/security-engine";
import {
  API_BASE_URL,
  fetchDirectusRooms,
  fetchMergedWatchlistGuests,
  getDirectusHeaders,
  getSecurityAuthActor,
  getSecurityStore,
} from "@/modules/hotel-operating-system/security-incidents/lib/security-store";
import { syncSecurityRecordToDirectus } from "@/modules/hotel-operating-system/security-incidents/lib/security-unified-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const issuePassSchema = z.object({
  action: z.literal("issue_pass").optional().default("issue_pass"),
  visitorName: z.string().trim().min(2, "Visitor name is required.").max(120),
  visitorType: z.enum(["guest_visitor", "contractor", "vendor_delivery"]),
  idType: z.enum([
    "Passport",
    "Driver's License",
    "National ID",
    "Company ID",
    "UMID / SSS",
  ]),
  idLast4: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{4}$/, "Enter exactly the last 4 characters of the ID."),
  visitingRoomId: z.coerce.number().int().positive().nullable().optional(),
  visitingRoomNumber: z.string().trim().max(24).nullable().optional(),
  hostName: z.string().trim().min(2, "Host or department is required.").max(120),
  purpose: z.string().trim().min(2, "Visit purpose is required.").max(240),
  expectedOutAt: z.string().trim().min(1, "Expected check-out time is required."),
});

const flagDnrSchema = z.object({
  action: z.literal("flag_dnr"),
  guestId: z.coerce.number().int().positive().optional(),
  fullName: z.string().trim().min(2, "Guest name is required.").max(120).optional(),
  email: z.string().trim().max(160).optional(),
  phone: z.string().trim().max(40).optional(),
  lastRoomNumber: z.string().trim().max(24).nullable().optional(),
  securityNote: z.string().trim().min(5, "Security note is required.").max(600),
});

const patchVisitorSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("checkout_pass"),
    passId: z.coerce.number().int().positive(),
  }),
  z.object({
    action: z.literal("clear_dnr"),
    guestId: z.coerce.number().int().positive(),
  }),
  z.object({
    action: z.literal("override_checkin"),
    guestId: z.coerce.number().int().positive(),
    managerPin: z.string().trim().regex(/^\d{4,6}$/, "Manager PIN must be 4-6 digits."),
    reason: z.string().trim().min(5, "Override reason is required.").max(300),
  }),
]);

export async function GET() {
  const auth = await getSecurityAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const store = getSecurityStore();
  const nowMs = Date.now();
  const passes = store.visitorPasses.map((p) => ({
    ...p,
    status: computeVisitorStatus(p, nowMs),
  }));
  const [rooms, allGuests] = await Promise.all([
    fetchDirectusRooms(),
    fetchMergedWatchlistGuests(),
  ]);

  return NextResponse.json({
    success: true,
    data: {
      visitorPasses: passes,
      watchlistGuests: applyConfidentialityShieldToWatchlist(allGuests, auth.role),
      rooms,
    },
  });
}

export async function POST(request: NextRequest) {
  const auth = await getSecurityAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const store = getSecurityStore();

    if (body.action === "flag_dnr") {
      if (!canAuthorizeManagerActions(auth.role)) {
        return NextResponse.json(
          { error: "Only Duty Manager or GM can add Watchlist flags." },
          { status: 403 }
        );
      }

      const parsed = flagDnrSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid watchlist payload." },
          { status: 400 }
        );
      }

      const data = parsed.data;
      const nowIso = new Date().toISOString();

      if (data.guestId) {
        if (API_BASE_URL) {
          await fetch(
            `${API_BASE_URL.replace(/\/$/, "")}/items/guests_hos/${data.guestId}`,
            {
              method: "PATCH",
              headers: getDirectusHeaders(),
              body: JSON.stringify({
                do_not_rent: true,
                security_note: data.securityNote,
              }),
            }
          ).catch(() => null);
        }

        const existingFallback = store.fallbackGuests.find(
          (g) => g.id === data.guestId
        );
        if (existingFallback) {
          existingFallback.doNotRent = true;
          existingFallback.securityNote = data.securityNote;
          existingFallback.flaggedAt = nowIso;
          existingFallback.flaggedBy = auth.actorName;
        } else {
          store.watchlistOverlay[data.guestId] = {
            doNotRent: true,
            securityNote: data.securityNote,
            flaggedAt: nowIso,
            flaggedBy: auth.actorName,
            lastRoomNumber: data.lastRoomNumber ?? null,
          };
        }
      } else {
        if (!data.fullName) {
          return NextResponse.json(
            { error: "Guest full name is required." },
            { status: 400 }
          );
        }
        const newId =
          Math.max(9000, ...store.fallbackGuests.map((g) => g.id)) + 1;
        store.fallbackGuests.unshift({
          id: newId,
          fullName: data.fullName,
          email: data.email || "",
          phone: data.phone || "",
          doNotRent: true,
          securityNote: data.securityNote,
          flaggedAt: nowIso,
          flaggedBy: auth.actorName,
          lastRoomNumber: data.lastRoomNumber ?? null,
        });
      }

      const allGuests = await fetchMergedWatchlistGuests();
      return NextResponse.json(
        {
          success: true,
          data: {
            watchlistGuests: applyConfidentialityShieldToWatchlist(
              allGuests,
              auth.role
            ),
          },
        },
        { status: 201 }
      );
    }

    const parsedPass = issuePassSchema.safeParse(body);
    if (!parsedPass.success) {
      return NextResponse.json(
        { error: parsedPass.error.issues[0]?.message || "Invalid pass payload." },
        { status: 400 }
      );
    }

    const d = parsedPass.data;
    const expDate = new Date(d.expectedOutAt);
    if (Number.isNaN(expDate.getTime())) {
      return NextResponse.json(
        { error: "Invalid expected check-out date/time." },
        { status: 400 }
      );
    }

    const passCode = `VP-${store.nextPassSeq++}`;
    const newId =
      store.visitorPasses.reduce((max, p) => Math.max(max, p.id), 0) + 1;
    const nowIso = new Date().toISOString();

    const newPass = {
      id: newId,
      passCode,
      visitorName: d.visitorName,
      visitorType: d.visitorType,
      idType: d.idType,
      idLast4: d.idLast4.toUpperCase(),
      visitingRoomId: d.visitingRoomId ?? null,
      visitingRoomNumber: d.visitingRoomNumber ?? null,
      hostName: d.hostName,
      purpose: d.purpose,
      expectedOutAt: expDate.toISOString(),
      status: computeVisitorStatus({
        status: "checked_in",
        expectedOutAt: expDate.toISOString(),
        checkedOutAt: null,
      }),
      issuedBy: auth.actorName,
      checkedInAt: nowIso,
      checkedOutAt: null,
    };

    if (API_BASE_URL) {
      await fetch(`${API_BASE_URL.replace(/\/$/, "")}/items/visitor_passes_hos`, {
        method: "POST",
        headers: getDirectusHeaders(),
        body: JSON.stringify({
          pass_code: newPass.passCode,
          visitor_name: newPass.visitorName,
          visitor_type: newPass.visitorType,
          id_type: newPass.idType,
          id_last4: newPass.idLast4,
          visiting_room_id: newPass.visitingRoomId,
          host_name: newPass.hostName,
          purpose: newPass.purpose,
          expected_out_at: newPass.expectedOutAt,
          status: newPass.status,
          issued_by: auth.userId ?? 1,
          checked_in_at: newPass.checkedInAt,
        }),
      }).catch(() => null);
    }

    store.visitorPasses.unshift(newPass);
    void syncSecurityRecordToDirectus({
      recordType: "visitor_pass",
      referenceCode: newPass.passCode,
      titleOrName: newPass.visitorName,
      categoryOrType: newPass.visitorType,
      severityOrStatus: newPass.status,
      roomId: newPass.visitingRoomId,
      actorName: newPass.issuedBy,
      occurredAt: newPass.checkedInAt,
      payload: {
        idType: newPass.idType,
        idLast4: newPass.idLast4,
        visitingRoomNumber: newPass.visitingRoomNumber,
        hostName: newPass.hostName,
        purpose: newPass.purpose,
        expectedOutAt: newPass.expectedOutAt,
      },
    });

    return NextResponse.json(
      { success: true, data: newPass },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process visitor request." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await getSecurityAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = patchVisitorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload." },
        { status: 400 }
      );
    }

    const store = getSecurityStore();
    const d = parsed.data;

    if (d.action === "checkout_pass") {
      const target = store.visitorPasses.find((p) => p.id === d.passId);
      if (!target) {
        return NextResponse.json(
          { error: "Visitor pass not found." },
          { status: 404 }
        );
      }
      if (target.status === "checked_out") {
        return NextResponse.json(
          { error: "Visitor pass is already checked out." },
          { status: 409 }
        );
      }
      target.status = "checked_out";
      target.checkedOutAt = new Date().toISOString();
      void syncSecurityRecordToDirectus({
        recordType: "visitor_pass",
        referenceCode: target.passCode,
        titleOrName: target.visitorName,
        categoryOrType: target.visitorType,
        severityOrStatus: target.status,
        roomId: target.visitingRoomId,
        actorName: target.issuedBy,
        occurredAt: target.checkedInAt,
        closedAt: target.checkedOutAt,
        payload: {
          idType: target.idType,
          idLast4: target.idLast4,
          visitingRoomNumber: target.visitingRoomNumber,
          hostName: target.hostName,
          purpose: target.purpose,
          expectedOutAt: target.expectedOutAt,
        },
      });
      return NextResponse.json({ success: true, data: target });
    }

    if (d.action === "clear_dnr") {
      if (!canAuthorizeManagerActions(auth.role)) {
        return NextResponse.json(
          { error: "Only Duty Manager or GM can remove Watchlist flags." },
          { status: 403 }
        );
      }
      const fb = store.fallbackGuests.find((g) => g.id === d.guestId);
      if (fb) {
        fb.doNotRent = false;
      } else {
        store.watchlistOverlay[d.guestId] = {
          doNotRent: false,
          securityNote: store.watchlistOverlay[d.guestId]?.securityNote ?? null,
          flaggedAt: store.watchlistOverlay[d.guestId]?.flaggedAt ?? null,
          flaggedBy: store.watchlistOverlay[d.guestId]?.flaggedBy ?? null,
          lastRoomNumber:
            store.watchlistOverlay[d.guestId]?.lastRoomNumber ?? null,
        };
      }
      const allGuests = await fetchMergedWatchlistGuests();
      return NextResponse.json({
        success: true,
        data: {
          watchlistGuests: applyConfidentialityShieldToWatchlist(
            allGuests,
            auth.role
          ),
        },
      });
    }

    // override_checkin
    if (!canAuthorizeManagerActions(auth.role)) {
      return NextResponse.json(
        { error: "Manager authorization required to override a Do-Not-Rent block." },
        { status: 403 }
      );
    }
    const guests = await fetchMergedWatchlistGuests();
    const guest = guests.find((g) => g.id === d.guestId);
    if (!guest) {
      return NextResponse.json(
        { error: "Watchlist guest not found." },
        { status: 404 }
      );
    }
    const auditEntry = {
      id: `OVR-${Date.now()}`,
      guestId: guest.id,
      guestName: guest.fullName,
      reason: d.reason,
      authorizedBy: auth.actorName,
      timestamp: new Date().toISOString(),
    };
    store.overrideAuditLogs.unshift(auditEntry);

    return NextResponse.json({
      success: true,
      data: auditEntry,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update visitor/watchlist record." },
      { status: 500 }
    );
  }
}
