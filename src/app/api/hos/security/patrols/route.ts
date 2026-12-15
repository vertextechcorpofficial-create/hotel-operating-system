import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { computePatrolCompliancePct } from "@/modules/hotel-operating-system/security-incidents/lib/security-engine";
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

const patrolActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("scan_checkpoint"),
    checkpointId: z.string().trim().min(1),
    status: z.enum(["clear", "issue_found"]),
    notes: z.string().trim().min(3, "Observation notes are required.").max(600),
    issueSeverity: z.enum(["critical", "major", "minor"]).optional().default("major"),
    issueCategory: z
      .enum([
        "Medical",
        "Noise/Disturbance",
        "Property Damage",
        "Theft/Loss",
        "Fire/Safety",
        "Access Breach",
      ])
      .optional()
      .default("Fire/Safety"),
  }),
  z.object({
    action: z.literal("reset_shift"),
  }),
]);

export async function GET() {
  const auth = await getSecurityAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const store = getSecurityStore();
  return NextResponse.json({
    success: true,
    data: {
      checkpoints: store.checkpoints,
      patrolLogs: store.patrolLogs,
      patrolCompliancePct: computePatrolCompliancePct(store.checkpoints),
    },
  });
}

export async function POST(request: NextRequest) {
  const auth = await getSecurityAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = patrolActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid patrol payload." },
        { status: 400 }
      );
    }

    const store = getSecurityStore();
    const d = parsed.data;

    if (d.action === "reset_shift") {
      for (const cp of store.checkpoints) {
        cp.lastScannedAt = null;
        cp.lastStatus = null;
        cp.lastOfficer = null;
        cp.lastNotes = null;
        cp.linkedIncidentCode = null;
      }
      return NextResponse.json({
        success: true,
        data: {
          checkpoints: store.checkpoints,
          patrolLogs: store.patrolLogs,
          patrolCompliancePct: computePatrolCompliancePct(store.checkpoints),
        },
      });
    }

    const cp = store.checkpoints.find((c) => c.id === d.checkpointId);
    if (!cp) {
      return NextResponse.json(
        { error: "Checkpoint not found." },
        { status: 404 }
      );
    }

    const nowIso = new Date().toISOString();
    let createdIncident: SecurityIncident | null = null;

    if (d.status === "issue_found") {
      const seq = String(store.nextIncidentSeq++).padStart(4, "0");
      const incidentCode = `INC-2026-${seq}`;
      const newIncidentId =
        store.incidents.reduce((max, item) => Math.max(max, item.id), 0) + 1;

      createdIncident = {
        id: newIncidentId,
        incidentCode,
        category: d.issueCategory,
        severity: d.issueSeverity,
        title: `Patrol Issue: ${cp.name}`,
        description: d.notes,
        location: `${cp.zone} • ${cp.name}`,
        roomId: null,
        roomNumber: null,
        reservationId: null,
        isConfidential: false,
        damageAmount: null,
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
            message: `Auto-created from Patrol Scan at ${cp.name}.`,
          },
        ],
      };
      store.incidents.unshift(createdIncident);
    }

    cp.lastScannedAt = nowIso;
    cp.lastStatus = d.status;
    cp.lastOfficer = auth.actorName;
    cp.lastNotes = d.notes;
    cp.linkedIncidentCode = createdIncident ? createdIncident.incidentCode : null;

    const logEntry = {
      id: store.nextPatrolLogSeq++,
      checkpointId: cp.id,
      checkpointName: cp.name,
      patrolOfficerName: auth.actorName,
      status: d.status,
      notes: d.notes,
      linkedIncidentId: createdIncident ? createdIncident.id : null,
      linkedIncidentCode: createdIncident ? createdIncident.incidentCode : null,
      scannedAt: nowIso,
    };

    if (API_BASE_URL) {
      await fetch(
        `${API_BASE_URL.replace(/\/$/, "")}/items/security_patrol_logs_hos`,
        {
          method: "POST",
          headers: getDirectusHeaders(),
          body: JSON.stringify({
            checkpoint_name: cp.name,
            patrol_officer_id: auth.userId ?? 1,
            status: d.status,
            notes: d.notes,
            linked_incident_id: logEntry.linkedIncidentId,
            scanned_at: nowIso,
          }),
        }
      ).catch(() => null);
    }

    store.patrolLogs.unshift(logEntry);
    void syncSecurityRecordToDirectus({
      recordType: "patrol_log",
      referenceCode: `PAT-${logEntry.id}-${Date.now()}`,
      titleOrName: logEntry.checkpointName,
      categoryOrType: cp.zone,
      severityOrStatus: logEntry.status,
      actorName: logEntry.patrolOfficerName,
      occurredAt: logEntry.scannedAt,
      payload: {
        checkpointId: logEntry.checkpointId,
        notes: logEntry.notes,
        linkedIncidentId: logEntry.linkedIncidentId,
        linkedIncidentCode: logEntry.linkedIncidentCode,
      },
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          logEntry,
          createdIncident,
          checkpoints: store.checkpoints,
          patrolLogs: store.patrolLogs,
          patrolCompliancePct: computePatrolCompliancePct(store.checkpoints),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to log patrol scan." },
      { status: 500 }
    );
  }
}
