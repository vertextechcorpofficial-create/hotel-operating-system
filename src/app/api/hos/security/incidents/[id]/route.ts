import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  canAccessConfidential,
  canAuthorizeManagerActions,
} from "@/modules/hotel-operating-system/security-incidents/lib/security-engine";
import {
  API_BASE_URL,
  getDirectusHeaders,
  getSecurityAuthActor,
  getSecurityStore,
  postDamageChargeToDirectus,
} from "@/modules/hotel-operating-system/security-incidents/lib/security-store";
import { syncSecurityRecordToDirectus } from "@/modules/hotel-operating-system/security-incidents/lib/security-unified-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchIncidentSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_status"),
    status: z.enum(["reported", "investigating", "action_taken"]),
  }),
  z.object({
    action: z.literal("close_incident"),
    resolutionNotes: z
      .string()
      .trim()
      .min(6, "Resolution notes are required to close an incident.")
      .max(1000),
  }),
  z.object({
    action: z.literal("add_statement"),
    message: z.string().trim().min(3, "Statement note is required.").max(1000),
  }),
  z.object({
    action: z.literal("append_addendum"),
    message: z.string().trim().min(3, "Addendum note is required.").max(1000),
  }),
  z.object({
    action: z.literal("spawn_maintenance"),
  }),
  z.object({
    action: z.literal("link_guest_relations"),
  }),
  z.object({
    action: z.literal("post_damage_folio"),
    damageAmount: z.coerce
      .number()
      .positive("Damage amount must be greater than ₱0.")
      .max(5000000),
    reservationId: z.coerce.number().int().positive().nullable().optional(),
  }),
]);

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return handleIncidentAction(request, context);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return handleIncidentAction(request, context);
}

async function handleIncidentAction(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getSecurityAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const incidentId = Number(id);
  if (!Number.isInteger(incidentId) || incidentId <= 0) {
    return NextResponse.json({ error: "Invalid incident ID." }, { status: 400 });
  }

  const store = getSecurityStore();
  const incident = store.incidents.find((inc) => inc.id === incidentId);
  if (!incident) {
    return NextResponse.json({ error: "Incident not found." }, { status: 404 });
  }

  if (incident.isConfidential && !canAccessConfidential(auth.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = patchIncidentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid incident action." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const nowIso = new Date().toISOString();

    const syncIncident = () =>
      void syncSecurityRecordToDirectus({
        recordType: "incident_report",
        referenceCode: incident.incidentCode,
        titleOrName: incident.title,
        categoryOrType: incident.category,
        severityOrStatus: incident.status,
        roomId: incident.roomId,
        reservationId: incident.reservationId,
        isConfidential: incident.isConfidential,
        damageAmount: incident.damageAmount,
        damagePosted: incident.damagePosted,
        actorName: incident.reportedBy,
        occurredAt: incident.occurredAt,
        closedAt: incident.closedAt,
        payload: {
          severity: incident.severity,
          description: incident.description,
          location: incident.location,
          roomNumber: incident.roomNumber,
          reviewedBy: incident.reviewedBy,
          resolutionNotes: incident.resolutionNotes,
          linkedMaintenanceId: incident.linkedMaintenanceId,
          linkedGuestRelationsId: incident.linkedGuestRelationsId,
          timeline: incident.timeline,
        },
      });

    if (d.action === "append_addendum") {
      if (incident.status !== "closed") {
        return NextResponse.json(
          { error: "Addendum notes are for closed incidents; use statement instead." },
          { status: 400 }
        );
      }
      incident.timeline.push({
        id: `tl-${Date.now()}`,
        timestamp: nowIso,
        actor: auth.actorName,
        type: "addendum",
        message: `Addendum: ${d.message}`,
      });
      syncIncident();
      return NextResponse.json({ success: true, data: incident });
    }

    // Immutability guard: closed incidents cannot be edited or transitioned
    if (incident.status === "closed") {
      return NextResponse.json(
        {
          error:
            "Closed incidents are immutable. Append an addendum note instead.",
        },
        { status: 409 }
      );
    }

    if (d.action === "update_status") {
      incident.status = d.status;
      incident.timeline.push({
        id: `tl-${Date.now()}`,
        timestamp: nowIso,
        actor: auth.actorName,
        type: "system",
        message: `Status moved to ${d.status.replace("_", " ").toUpperCase()}.`,
      });
      syncIncident();
      return NextResponse.json({ success: true, data: incident });
    }

    if (d.action === "add_statement") {
      incident.timeline.push({
        id: `tl-${Date.now()}`,
        timestamp: nowIso,
        actor: auth.actorName,
        type: "statement",
        message: d.message,
      });
      syncIncident();
      return NextResponse.json({ success: true, data: incident });
    }

    if (d.action === "spawn_maintenance") {
      if (incident.linkedMaintenanceId) {
        return NextResponse.json(
          { error: "Engineering repair ticket is already linked." },
          { status: 409 }
        );
      }
      const ticketCode = `MWO-${new Date().getFullYear()}-${String(
        100 + incident.id
      )}`;
      if (API_BASE_URL) {
        await fetch(
          `${API_BASE_URL.replace(/\/$/, "")}/items/maintenance_work_orders_hos`,
          {
            method: "POST",
            headers: getDirectusHeaders(),
            body: JSON.stringify({
              ticket_code: ticketCode,
              source_type: "security_damage",
              incident_code: incident.incidentCode,
              room_id: incident.roomId,
              title: incident.title,
              priority: incident.severity === "critical" ? "urgent" : "high",
              status: "open",
            }),
          }
        ).catch(() => null);
      }
      incident.linkedMaintenanceId = ticketCode;
      if (incident.status === "reported" || incident.status === "investigating") {
        incident.status = "action_taken";
      }
      incident.timeline.push({
        id: `tl-${Date.now()}`,
        timestamp: nowIso,
        actor: auth.actorName,
        type: "ticket",
        message: `Spawned Engineering Repair Ticket ${ticketCode}.`,
      });
      syncIncident();
      return NextResponse.json({ success: true, data: incident });
    }

    if (d.action === "link_guest_relations") {
      if (incident.linkedGuestRelationsId) {
        return NextResponse.json(
          { error: "Guest Relations case is already linked." },
          { status: 409 }
        );
      }
      const caseCode = `GR-${new Date().getFullYear()}-${String(
        200 + incident.id
      )}`;
      if (API_BASE_URL) {
        await fetch(
          `${API_BASE_URL.replace(/\/$/, "")}/items/guest_relations_cases_hos`,
          {
            method: "POST",
            headers: getDirectusHeaders(),
            body: JSON.stringify({
              case_code: caseCode,
              incident_code: incident.incidentCode,
              title: incident.title,
              status: "open",
            }),
          }
        ).catch(() => null);
      }
      incident.linkedGuestRelationsId = caseCode;
      incident.timeline.push({
        id: `tl-${Date.now()}`,
        timestamp: nowIso,
        actor: auth.actorName,
        type: "ticket",
        message: `Escalated & linked to Guest Relations Case ${caseCode}.`,
      });
      syncIncident();
      return NextResponse.json({ success: true, data: incident });
    }

    if (d.action === "post_damage_folio") {
      if (!canAuthorizeManagerActions(auth.role)) {
        return NextResponse.json(
          { error: "Manager approval is required to post damage fees to a folio." },
          { status: 403 }
        );
      }
      if (incident.damagePosted) {
        return NextResponse.json(
          { error: "Damage charge has already been posted to the guest folio." },
          { status: 409 }
        );
      }
      const targetReservationId =
        d.reservationId ?? incident.reservationId ?? null;
      if (!targetReservationId && !incident.roomNumber) {
        return NextResponse.json(
          {
            error:
              "Select a linked reservation or room before posting a damage fee.",
          },
          { status: 400 }
        );
      }

      const directusResult = await postDamageChargeToDirectus({
        reservationId: targetReservationId,
        incidentCode: incident.incidentCode,
        amount: d.damageAmount,
        description: incident.title,
        actorName: auth.actorName,
      });

      incident.damageAmount = d.damageAmount;
      incident.reservationId = targetReservationId;
      incident.damagePosted = true;
      incident.status = "action_taken";
      incident.timeline.push({
        id: `tl-${Date.now()}`,
        timestamp: nowIso,
        actor: auth.actorName,
        type: "folio",
        message: `Posted approved damage recovery of ₱${d.damageAmount.toLocaleString(
          "en-PH",
          { minimumFractionDigits: 2 }
        )} to Guest Folio${
          targetReservationId ? ` (Reservation #${targetReservationId})` : ""
        }${directusResult.postedToDirectus ? " [Directus Synced]" : ""}.`,
      });

      syncIncident();
      return NextResponse.json({ success: true, data: incident });
    }

    // close_incident
    if (!canAuthorizeManagerActions(auth.role)) {
      return NextResponse.json(
        { error: "Only Duty Manager or GM can sign off and close incidents." },
        { status: 403 }
      );
    }

    incident.status = "closed";
    incident.reviewedBy = auth.actorName;
    incident.resolutionNotes = d.resolutionNotes;
    incident.closedAt = nowIso;
    incident.timeline.push({
      id: `tl-${Date.now()}`,
      timestamp: nowIso,
      actor: auth.actorName,
      type: "closure",
      message: `Closed by ${auth.actorName}: ${d.resolutionNotes}`,
    });

    return NextResponse.json({ success: true, data: incident });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update incident." },
      { status: 500 }
    );
  }
}
