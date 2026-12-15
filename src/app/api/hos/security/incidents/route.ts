import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { applyConfidentialityShieldToIncidents } from "@/modules/hotel-operating-system/security-incidents/lib/security-engine";
import {
  API_BASE_URL,
  getDirectusHeaders,
  getSecurityAuthActor,
  getSecurityStore,
} from "@/modules/hotel-operating-system/security-incidents/lib/security-store";
import { syncSecurityRecordToDirectus } from "@/modules/hotel-operating-system/security-incidents/lib/security-unified-sync";
import type { SecurityIncident } from "@/modules/hotel-operating-system/security-incidents/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createIncidentSchema = z.object({
  category: z.enum([
    "Medical",
    "Noise/Disturbance",
    "Property Damage",
    "Theft/Loss",
    "Fire/Safety",
    "Access Breach",
  ]),
  severity: z.enum(["critical", "major", "minor"]),
  title: z.string().trim().min(4, "Incident title is required.").max(160),
  description: z.string().trim().min(8, "Description is required.").max(2000),
  location: z.string().trim().min(2, "Location is required.").max(160),
  roomId: z.coerce.number().int().positive().nullable().optional(),
  roomNumber: z.string().trim().max(24).nullable().optional(),
  reservationId: z.coerce.number().int().positive().nullable().optional(),
  isConfidential: z.boolean().optional().default(false),
  damageAmount: z.coerce.number().min(0).max(5000000).nullable().optional(),
});

export async function GET() {
  const auth = await getSecurityAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const store = getSecurityStore();
  const visibleIncidents = applyConfidentialityShieldToIncidents(
    store.incidents,
    auth.role
  );

  return NextResponse.json({
    success: true,
    data: visibleIncidents,
  });
}

export async function POST(request: NextRequest) {
  const auth = await getSecurityAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createIncidentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid incident payload." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const store = getSecurityStore();
    const seq = String(store.nextIncidentSeq++).padStart(4, "0");
    const incidentCode = `INC-2026-${seq}`;
    const newId =
      store.incidents.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    const nowIso = new Date().toISOString();

    const newIncident: SecurityIncident = {
      id: newId,
      incidentCode,
      category: d.category,
      severity: d.severity,
      title: d.title,
      description: d.description,
      location: d.location,
      roomId: d.roomId ?? null,
      roomNumber: d.roomNumber ?? null,
      reservationId: d.reservationId ?? null,
      isConfidential: d.isConfidential,
      damageAmount:
        d.damageAmount && d.damageAmount > 0 ? d.damageAmount : null,
      damagePosted: false,
      status: "reported",
      reportedBy: auth.actorName,
      reviewedBy: null,
      resolutionNotes: null,
      occurredAt: nowIso,
      closedAt: null,
      linkedMaintenanceId: null,
      linkedGuestRelationsId: null,
      timeline: [
        {
          id: `tl-${Date.now()}`,
          timestamp: nowIso,
          actor: auth.actorName,
          type: "system",
          message: `Incident filed (${d.severity.toUpperCase()} • ${d.category}).${
            d.isConfidential ? " Marked Confidential." : ""
          }`,
        },
      ],
    };

    if (API_BASE_URL) {
      await fetch(
        `${API_BASE_URL.replace(/\/$/, "")}/items/security_incidents_hos`,
        {
          method: "POST",
          headers: getDirectusHeaders(),
          body: JSON.stringify({
            incident_code: newIncident.incidentCode,
            category: newIncident.category,
            severity: newIncident.severity,
            title: newIncident.title,
            description: newIncident.description,
            location: newIncident.location,
            room_id: newIncident.roomId,
            reservation_id: newIncident.reservationId,
            is_confidential: newIncident.isConfidential,
            damage_amount: newIncident.damageAmount,
            damage_posted: false,
            status: newIncident.status,
            reported_by: auth.userId ?? 1,
            occurred_at: newIncident.occurredAt,
          }),
        }
      ).catch(() => null);
    }

    store.incidents.unshift(newIncident);
    void syncSecurityRecordToDirectus({
      recordType: "incident_report",
      referenceCode: newIncident.incidentCode,
      titleOrName: newIncident.title,
      categoryOrType: newIncident.category,
      severityOrStatus: newIncident.status,
      roomId: newIncident.roomId,
      reservationId: newIncident.reservationId,
      isConfidential: newIncident.isConfidential,
      damageAmount: newIncident.damageAmount,
      damagePosted: newIncident.damagePosted,
      actorName: newIncident.reportedBy,
      occurredAt: newIncident.occurredAt,
      payload: {
        severity: newIncident.severity,
        description: newIncident.description,
        location: newIncident.location,
        roomNumber: newIncident.roomNumber,
        timeline: newIncident.timeline,
      },
    });

    return NextResponse.json(
      { success: true, data: newIncident },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to file incident." },
      { status: 500 }
    );
  }
}
