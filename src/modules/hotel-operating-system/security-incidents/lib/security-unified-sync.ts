import type {
  PatrolLogEntry,
  SecurityIncident,
  VisitorPass,
} from "../types";
import { API_BASE_URL, getDirectusHeaders } from "./security-store";

export async function syncSecurityRecordToDirectus(params: {
  recordType: "visitor_pass" | "incident_report" | "patrol_log" | "watchlist_flag";
  referenceCode: string;
  titleOrName: string;
  categoryOrType?: string | null;
  severityOrStatus: string;
  roomId?: number | null;
  reservationId?: number | null;
  guestId?: number | null;
  isConfidential?: boolean;
  damageAmount?: number | null;
  damagePosted?: boolean;
  actorName?: string | null;
  payload?: Record<string, unknown>;
  occurredAt?: string;
  closedAt?: string | null;
}): Promise<boolean> {
  if (!API_BASE_URL) return false;
  const base = API_BASE_URL.replace(/\/$/, "");
  const headers = getDirectusHeaders();

  const body = {
    record_type: params.recordType,
    reference_code: params.referenceCode,
    title_or_name: params.titleOrName,
    category_or_type: params.categoryOrType ?? null,
    severity_or_status: params.severityOrStatus,
    room_id: params.roomId ?? null,
    reservation_id: params.reservationId ?? null,
    guest_id: params.guestId ?? null,
    is_confidential: params.isConfidential ? 1 : 0,
    damage_amount: params.damageAmount ?? null,
    damage_posted: params.damagePosted ? 1 : 0,
    actor_name: params.actorName ?? null,
    payload: params.payload ?? {},
    occurred_at: (params.occurredAt ?? new Date().toISOString())
      .slice(0, 19)
      .replace("T", " "),
    closed_at: params.closedAt
      ? params.closedAt.slice(0, 19).replace("T", " ")
      : null,
  };

  try {
    const existingRes = await fetch(
      `${base}/items/security_logbook_hos?filter[reference_code][_eq]=${encodeURIComponent(
        params.referenceCode
      )}&limit=1&fields=id`,
      { headers, cache: "no-store" }
    );
    if (existingRes.ok) {
      const existingJson = (await existingRes.json()) as {
        data?: Array<{ id: number }>;
      };
      const existingId = existingJson.data?.[0]?.id;
      if (existingId) {
        const patchRes = await fetch(
          `${base}/items/security_logbook_hos/${existingId}`,
          {
            method: "PATCH",
            headers,
            body: JSON.stringify(body),
          }
        );
        return patchRes.ok;
      }
    }

    const postRes = await fetch(`${base}/items/security_logbook_hos`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    return postRes.ok;
  } catch {
    return false;
  }
}

export async function fetchUnifiedSecurityRecords(): Promise<{
  ok: boolean;
  passes: VisitorPass[];
  incidents: SecurityIncident[];
  patrolLogs: PatrolLogEntry[];
}> {
  if (!API_BASE_URL) {
    return { ok: false, passes: [], incidents: [], patrolLogs: [] };
  }
  try {
    const res = await fetch(
      `${API_BASE_URL.replace(/\/$/, "")}/items/security_logbook_hos?limit=500&sort=-id`,
      { headers: getDirectusHeaders(), cache: "no-store" }
    );
    if (!res.ok) {
      return { ok: false, passes: [], incidents: [], patrolLogs: [] };
    }
    const json = (await res.json()) as {
      data?: Array<Record<string, unknown>>;
    };
    const rows = json.data ?? [];
    if (rows.length === 0) {
      return { ok: false, passes: [], incidents: [], patrolLogs: [] };
    }

    const passes: VisitorPass[] = [];
    const incidents: SecurityIncident[] = [];
    const patrolLogs: PatrolLogEntry[] = [];

    for (const r of rows) {
      const type = String(r.record_type ?? "");
      const payload =
        typeof r.payload === "string"
          ? (JSON.parse(r.payload) as Record<string, unknown>)
          : ((r.payload ?? {}) as Record<string, unknown>);

      if (type === "visitor_pass") {
        passes.push({
          id: Number(r.id),
          passCode: String(r.reference_code),
          visitorName: String(r.title_or_name),
          visitorType: String(
            r.category_or_type ?? "guest_visitor"
          ) as VisitorPass["visitorType"],
          idType: String(payload.idType ?? "Driver's License") as VisitorPass["idType"],
          idLast4: String(payload.idLast4 ?? "0000"),
          visitingRoomId: r.room_id ? Number(r.room_id) : null,
          visitingRoomNumber: payload.visitingRoomNumber
            ? String(payload.visitingRoomNumber)
            : null,
          hostName: String(payload.hostName ?? "Front Desk"),
          purpose: String(payload.purpose ?? ""),
          expectedOutAt: String(payload.expectedOutAt ?? r.occurred_at),
          status: String(
            r.severity_or_status ?? "checked_in"
          ) as VisitorPass["status"],
          issuedBy: String(r.actor_name ?? "Security"),
          checkedInAt: String(r.occurred_at),
          checkedOutAt: r.closed_at ? String(r.closed_at) : null,
        });
      } else if (type === "incident_report") {
        incidents.push({
          id: Number(r.id),
          incidentCode: String(r.reference_code),
          category: String(
            r.category_or_type ?? "Fire/Safety"
          ) as SecurityIncident["category"],
          severity: String(
            payload.severity ?? "major"
          ) as SecurityIncident["severity"],
          title: String(r.title_or_name),
          description: String(payload.description ?? ""),
          location: String(payload.location ?? ""),
          roomId: r.room_id ? Number(r.room_id) : null,
          roomNumber: payload.roomNumber ? String(payload.roomNumber) : null,
          reservationId: r.reservation_id ? Number(r.reservation_id) : null,
          isConfidential: Boolean(r.is_confidential),
          damageAmount: r.damage_amount ? Number(r.damage_amount) : null,
          damagePosted: Boolean(r.damage_posted),
          status: String(
            r.severity_or_status ?? "reported"
          ) as SecurityIncident["status"],
          reportedBy: String(r.actor_name ?? "Security"),
          reviewedBy: payload.reviewedBy ? String(payload.reviewedBy) : null,
          resolutionNotes: payload.resolutionNotes
            ? String(payload.resolutionNotes)
            : null,
          occurredAt: String(r.occurred_at),
          closedAt: r.closed_at ? String(r.closed_at) : null,
          linkedMaintenanceId: payload.linkedMaintenanceId
            ? String(payload.linkedMaintenanceId)
            : null,
          linkedGuestRelationsId: payload.linkedGuestRelationsId
            ? String(payload.linkedGuestRelationsId)
            : null,
          timeline: Array.isArray(payload.timeline)
            ? (payload.timeline as SecurityIncident["timeline"])
            : [],
        });
      } else if (type === "patrol_log") {
        patrolLogs.push({
          id: Number(r.id),
          checkpointId: String(payload.checkpointId ?? "cp-1"),
          checkpointName: String(r.title_or_name),
          patrolOfficerName: String(r.actor_name ?? "Security Officer"),
          status: String(
            r.severity_or_status ?? "clear"
          ) as PatrolLogEntry["status"],
          notes: String(payload.notes ?? ""),
          linkedIncidentId: payload.linkedIncidentId
            ? Number(payload.linkedIncidentId)
            : null,
          linkedIncidentCode: payload.linkedIncidentCode
            ? String(payload.linkedIncidentCode)
            : null,
          scannedAt: String(r.occurred_at),
        });
      }
    }

    return { ok: true, passes, incidents, patrolLogs };
  } catch {
    return { ok: false, passes: [], incidents: [], patrolLogs: [] };
  }
}
