import { cookies } from "next/headers";
import { COOKIE_NAME, decodeJwtPayload } from "@/lib/auth-utils";
import type {
  PatrolCheckpoint,
  PatrolLogEntry,
  ReservationOption,
  RoomOption,
  SecurityIncident,
  SecurityModuleSnapshot,
  SecurityRole,
  VisitorPass,
  WatchlistGuest,
} from "../types";
import {
  applyConfidentialityShieldToIncidents,
  applyConfidentialityShieldToWatchlist,
  canAccessConfidential,
  canAuthorizeManagerActions,
  computePatrolCompliancePct,
  computeVisitorStatus,
  resolveSecurityRoleFromClaims,
} from "./security-engine";
import { fetchUnifiedSecurityRecords } from "./security-unified-sync";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || process.env.API_BASE_URL || "";

export function getManilaNowIso(offsetMinutes = 0): string {
  return new Date(Date.now() + offsetMinutes * 60 * 1000).toISOString();
}

export async function getSecurityAuthActor(): Promise<{
  authenticated: boolean;
  userId: number | null;
  actorName: string;
  role: SecurityRole;
}> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) {
    return {
      authenticated: false,
      userId: null,
      actorName: "Unauthenticated",
      role: "front_desk",
    };
  }
  const payload = decodeJwtPayload(token);
  if (!payload) {
    return {
      authenticated: false,
      userId: null,
      actorName: "Unauthenticated",
      role: "front_desk",
    };
  }
  if (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now()) {
    return {
      authenticated: false,
      userId: null,
      actorName: "Expired Session",
      role: "front_desk",
    };
  }

  const rawSub = payload.sub;
  const userId =
    typeof rawSub === "number"
      ? rawSub
      : typeof rawSub === "string" && /^\d+$/.test(rawSub)
      ? parseInt(rawSub, 10)
      : null;

  const first =
    (typeof payload.Firstname === "string" && payload.Firstname) ||
    (typeof payload.first_name === "string" && payload.first_name) ||
    "";
  const last =
    (typeof payload.Lastname === "string" && payload.Lastname) ||
    (typeof payload.last_name === "string" && payload.last_name) ||
    "";
  const actorName =
    [first, last].filter(Boolean).join(" ") ||
    (typeof payload.name === "string" && payload.name) ||
    (typeof payload.email === "string" && payload.email) ||
    "Staff Operator";

  const rawRole =
    (typeof payload.role === "string" && payload.role) ||
    (typeof payload.Role === "string" && payload.Role) ||
    (typeof payload.department === "string" && payload.department) ||
    (typeof payload.position === "string" && payload.position) ||
    "";

  return {
    authenticated: true,
    userId,
    actorName,
    role: resolveSecurityRoleFromClaims(rawRole),
  };
}

export function getDirectusHeaders(): Record<string, string> {
  const staticToken = process.env.DIRECTUS_STATIC_TOKEN;
  return {
    "Content-Type": "application/json",
    ...(staticToken ? { Authorization: `Bearer ${staticToken}` } : {}),
  };
}

interface SecurityMemoryStore {
  visitorPasses: VisitorPass[];
  watchlistOverlay: Record<
    number,
    {
      doNotRent: boolean;
      securityNote: string | null;
      flaggedAt: string | null;
      flaggedBy: string | null;
      lastRoomNumber: string | null;
    }
  >;
  fallbackGuests: WatchlistGuest[];
  incidents: SecurityIncident[];
  checkpoints: PatrolCheckpoint[];
  patrolLogs: PatrolLogEntry[];
  overrideAuditLogs: Array<{
    id: string;
    guestId: number;
    guestName: string;
    reason: string;
    authorizedBy: string;
    timestamp: string;
  }>;
  nextPassSeq: number;
  nextIncidentSeq: number;
  nextPatrolLogSeq: number;
}

const globalForSecurity = globalThis as unknown as {
  __hosSecurityIncidentsStore?: SecurityMemoryStore;
};

function buildInitialStore(): SecurityMemoryStore {
  const now = Date.now();
  const isoAgo = (mins: number) =>
    new Date(now - mins * 60 * 1000).toISOString();
  const isoAhead = (mins: number) =>
    new Date(now + mins * 60 * 1000).toISOString();

  return {
    visitorPasses: [
      {
        id: 1,
        passCode: "VP-1042",
        visitorName: "Marco Villanueva",
        visitorType: "guest_visitor",
        idType: "Driver's License",
        idLast4: "4819",
        visitingRoomId: null,
        visitingRoomNumber: "305",
        hostName: "Elena Rostova",
        purpose: "Family visit & dinner",
        expectedOutAt: isoAgo(75), // Overdue curfew for demo realism
        status: "overdue",
        issuedBy: "Officer R. Mendoza",
        checkedInAt: isoAgo(260),
        checkedOutAt: null,
      },
      {
        id: 2,
        passCode: "VP-1043",
        visitorName: "Engr. Paolo Bautista",
        visitorType: "contractor",
        idType: "Company ID",
        idLast4: "7721",
        visitingRoomId: null,
        visitingRoomNumber: null,
        hostName: "Engineering Dept",
        purpose: "Chiller plant pressure calibration",
        expectedOutAt: isoAhead(180),
        status: "checked_in",
        issuedBy: "Officer R. Mendoza",
        checkedInAt: isoAgo(95),
        checkedOutAt: null,
      },
      {
        id: 3,
        passCode: "VP-1044",
        visitorName: "LBC Express Courier",
        visitorType: "vendor_delivery",
        idType: "Company ID",
        idLast4: "3092",
        visitingRoomId: null,
        visitingRoomNumber: null,
        hostName: "Receiving & Stewarding",
        purpose: "VIP amenity crate drop-off",
        expectedOutAt: isoAhead(45),
        status: "checked_in",
        issuedBy: "Officer J. Navarro",
        checkedInAt: isoAgo(20),
        checkedOutAt: null,
      },
      {
        id: 4,
        passCode: "VP-1041",
        visitorName: "Clarisse Tan",
        visitorType: "guest_visitor",
        idType: "Passport",
        idLast4: "9104",
        visitingRoomId: null,
        visitingRoomNumber: "204",
        hostName: "David Chen",
        purpose: "Business meeting in lobby lounge",
        expectedOutAt: isoAgo(120),
        status: "checked_out",
        issuedBy: "Officer J. Navarro",
        checkedInAt: isoAgo(300),
        checkedOutAt: isoAgo(135),
      },
    ],
    watchlistOverlay: {},
    fallbackGuests: [
      {
        id: 9001,
        fullName: "Victor Drago",
        email: "v.drago@example.com",
        phone: "+63 917 555 0194",
        doNotRent: true,
        securityNote:
          "Unresolved property damage balance from Nov 2026 stay; verbal altercation at lobby bar.",
        flaggedAt: isoAgo(1440 * 5),
        flaggedBy: "Chief Security Officer",
        lastRoomNumber: "412",
      },
      {
        id: 9002,
        fullName: "Amanda Reyes",
        email: "amanda.r@example.com",
        phone: "+63 918 555 0142",
        doNotRent: true,
        securityNote:
          "Smoking violation + tampered smoke detector in non-smoking suite.",
        flaggedAt: isoAgo(1440 * 12),
        flaggedBy: "Duty Manager",
        lastRoomNumber: "308",
      },
    ],
    incidents: [
      {
        id: 1,
        incidentCode: "INC-2026-0031",
        category: "Property Damage",
        severity: "major",
        title: "Shattered vanity mirror in Suite 305",
        description:
          "Housekeeping supervisor reported cracked bathroom vanity mirror during turn-down inspection. Guest acknowledged accidental luggage impact.",
        location: "3rd Floor • Room 305",
        roomId: null,
        roomNumber: "305",
        reservationId: null,
        isConfidential: false,
        damageAmount: 8500,
        damagePosted: false,
        status: "investigating",
        reportedBy: "Officer R. Mendoza",
        reviewedBy: null,
        resolutionNotes: null,
        occurredAt: isoAgo(190),
        closedAt: null,
        linkedMaintenanceId: null,
        linkedGuestRelationsId: null,
        timeline: [
          {
            id: "tl-101",
            timestamp: isoAgo(190),
            actor: "Officer R. Mendoza",
            type: "system",
            message: "Incident filed (Major • Property Damage).",
          },
          {
            id: "tl-102",
            timestamp: isoAgo(165),
            actor: "Duty Manager",
            type: "statement",
            message:
              "Engineering quote obtained: ₱8,500.00 replacement glass + labor.",
          },
        ],
      },
      {
        id: 2,
        incidentCode: "INC-2026-0030",
        category: "Noise/Disturbance",
        severity: "minor",
        title: "After-hours corridor music complaint",
        description:
          "Adjacent suite requested quiet hours enforcement at 23:40. Security issued verbal reminder; music lowered immediately.",
        location: "2nd Floor • East Wing Corridor",
        roomId: null,
        roomNumber: "208",
        reservationId: null,
        isConfidential: false,
        damageAmount: null,
        damagePosted: false,
        status: "action_taken",
        reportedBy: "Officer J. Navarro",
        reviewedBy: null,
        resolutionNotes: null,
        occurredAt: isoAgo(620),
        closedAt: null,
        linkedMaintenanceId: null,
        linkedGuestRelationsId: null,
        timeline: [
          {
            id: "tl-201",
            timestamp: isoAgo(620),
            actor: "Officer J. Navarro",
            type: "system",
            message: "Incident filed (Minor • Noise/Disturbance).",
          },
        ],
      },
      {
        id: 3,
        incidentCode: "INC-2026-0029",
        category: "Access Breach",
        severity: "critical",
        title: "Restricted back-of-house stairwell door propped open",
        description:
          "Magnetic contact alarm triggered at BOH Service Stairwell B. Confidential CCTV review initiated for vendor badge audit.",
        location: "Basement 1 • Service Stairwell B",
        roomId: null,
        roomNumber: null,
        reservationId: null,
        isConfidential: true,
        damageAmount: null,
        damagePosted: false,
        status: "investigating",
        reportedBy: "Chief Security Officer",
        reviewedBy: null,
        resolutionNotes: null,
        occurredAt: isoAgo(95),
        closedAt: null,
        linkedMaintenanceId: null,
        linkedGuestRelationsId: null,
        timeline: [
          {
            id: "tl-301",
            timestamp: isoAgo(95),
            actor: "Chief Security Officer",
            type: "system",
            message:
              "Confidential incident filed (Critical • Access Breach). Restricted to Duty Manager / GM.",
          },
        ],
      },
      {
        id: 4,
        incidentCode: "INC-2026-0028",
        category: "Medical",
        severity: "major",
        title: "Guest mild heat exhaustion at Pool Deck",
        description:
          "First-aid team provided hydration and shaded rest; guest declined ambulance transport and returned to suite.",
        location: "Pool Deck • Cabana 2",
        roomId: null,
        roomNumber: "104",
        reservationId: null,
        isConfidential: false,
        damageAmount: null,
        damagePosted: false,
        status: "closed",
        reportedBy: "Officer R. Mendoza",
        reviewedBy: "Duty Manager",
        resolutionNotes:
          "Medical waiver signed and filed. Wellness check completed 2 hours later.",
        occurredAt: isoAgo(1440),
        closedAt: isoAgo(1320),
        linkedMaintenanceId: null,
        linkedGuestRelationsId: "GR-2026-019",
        timeline: [
          {
            id: "tl-401",
            timestamp: isoAgo(1440),
            actor: "Officer R. Mendoza",
            type: "system",
            message: "Incident filed (Major • Medical).",
          },
          {
            id: "tl-402",
            timestamp: isoAgo(1320),
            actor: "Duty Manager",
            type: "closure",
            message:
              "Closed by Duty Manager: Medical waiver signed and filed. Wellness check completed 2 hours later.",
          },
        ],
      },
    ],
    checkpoints: [
      {
        id: "cp-1",
        name: "Main Lobby & Concierge",
        zone: "Ground Floor",
        lastScannedAt: isoAgo(42),
        lastStatus: "clear",
        lastOfficer: "Officer R. Mendoza",
        lastNotes: "All entry doors secure, bell desk staffed.",
        linkedIncidentCode: null,
      },
      {
        id: "cp-2",
        name: "Basement Parking & Ramp",
        zone: "B1 Perimeter",
        lastScannedAt: isoAgo(38),
        lastStatus: "clear",
        lastOfficer: "Officer R. Mendoza",
        lastNotes: "Boom barrier operational, lighting normal.",
        linkedIncidentCode: null,
      },
      {
        id: "cp-3",
        name: "BOH Service Stairwell B",
        zone: "Basement 1",
        lastScannedAt: isoAgo(95),
        lastStatus: "issue_found",
        lastOfficer: "Officer J. Navarro",
        lastNotes: "Door magnet propped open; incident INC-2026-0029 logged.",
        linkedIncidentCode: "INC-2026-0029",
      },
      {
        id: "cp-4",
        name: "Pool Deck & Cabanas",
        zone: "2nd Floor Terrace",
        lastScannedAt: isoAgo(25),
        lastStatus: "clear",
        lastOfficer: "Officer R. Mendoza",
        lastNotes: "Pool gate locked after hours.",
        linkedIncidentCode: null,
      },
      {
        id: "cp-5",
        name: "3rd Floor Guest Corridor",
        zone: "3rd Floor",
        lastScannedAt: isoAgo(18),
        lastStatus: "clear",
        lastOfficer: "Officer J. Navarro",
        lastNotes: "Quiet corridors, emergency exit clear.",
        linkedIncidentCode: null,
      },
      {
        id: "cp-6",
        name: "4th Floor VIP Suites",
        zone: "4th Floor",
        lastScannedAt: isoAgo(14),
        lastStatus: "clear",
        lastOfficer: "Officer J. Navarro",
        lastNotes: "All fire doors latched.",
        linkedIncidentCode: null,
      },
      {
        id: "cp-7",
        name: "Chiller Plant & Generator",
        zone: "Utility Wing",
        lastScannedAt: null,
        lastStatus: null,
        lastOfficer: null,
        lastNotes: null,
        linkedIncidentCode: null,
      },
      {
        id: "cp-8",
        name: "Loading Bay & Receiving",
        zone: "Rear Perimeter",
        lastScannedAt: null,
        lastStatus: null,
        lastOfficer: null,
        lastNotes: null,
        linkedIncidentCode: null,
      },
    ],
    patrolLogs: [
      {
        id: 1,
        checkpointId: "cp-6",
        checkpointName: "4th Floor VIP Suites",
        patrolOfficerName: "Officer J. Navarro",
        status: "clear",
        notes: "All fire doors latched.",
        linkedIncidentId: null,
        linkedIncidentCode: null,
        scannedAt: isoAgo(14),
      },
      {
        id: 2,
        checkpointId: "cp-3",
        checkpointName: "BOH Service Stairwell B",
        patrolOfficerName: "Officer J. Navarro",
        status: "issue_found",
        notes: "Door magnet propped open; vendor badge audit needed.",
        linkedIncidentId: 3,
        linkedIncidentCode: "INC-2026-0029",
        scannedAt: isoAgo(95),
      },
      {
        id: 3,
        checkpointId: "cp-1",
        checkpointName: "Main Lobby & Concierge",
        patrolOfficerName: "Officer R. Mendoza",
        status: "clear",
        notes: "All entry doors secure, bell desk staffed.",
        linkedIncidentId: null,
        linkedIncidentCode: null,
        scannedAt: isoAgo(42),
      },
    ],
    overrideAuditLogs: [],
    nextPassSeq: 1045,
    nextIncidentSeq: 32,
    nextPatrolLogSeq: 4,
  };
}

export function getSecurityStore(): SecurityMemoryStore {
  if (!globalForSecurity.__hosSecurityIncidentsStore) {
    globalForSecurity.__hosSecurityIncidentsStore = buildInitialStore();
  }
  return globalForSecurity.__hosSecurityIncidentsStore;
}

export async function fetchDirectusRooms(): Promise<RoomOption[]> {
  if (!API_BASE_URL) return [];
  try {
    const res = await fetch(
      `${API_BASE_URL.replace(/\/$/, "")}/items/rooms_hos?limit=200&fields=id,room_number,room_type`,
      { headers: getDirectusHeaders(), cache: "no-store" }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: Array<{
        id: number;
        room_number?: string | number;
        room_type?: string | { name?: string };
      }>;
    };
    return (json.data ?? []).map((r) => ({
      id: Number(r.id),
      roomNumber: String(r.room_number ?? r.id),
      roomType:
        typeof r.room_type === "string"
          ? r.room_type
          : r.room_type?.name || "Standard Room",
    }));
  } catch {
    return [];
  }
}

export async function fetchDirectusReservations(): Promise<ReservationOption[]> {
  if (!API_BASE_URL) return [];
  try {
    const res = await fetch(
      `${API_BASE_URL.replace(/\/$/, "")}/items/reservations_hos?limit=100&sort=-id&fields=id,guest_name,room_id,status`,
      { headers: getDirectusHeaders(), cache: "no-store" }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: Array<{
        id: number;
        guest_name?: string;
        room_id?: number | null;
        status?: string;
      }>;
    };
    return (json.data ?? []).map((r) => ({
      id: Number(r.id),
      guestName: r.guest_name || `Reservation #${r.id}`,
      roomId: r.room_id ? Number(r.room_id) : null,
      roomNumber: r.room_id ? String(r.room_id) : null,
      status: r.status || "checked_in",
    }));
  } catch {
    return [];
  }
}

export async function fetchMergedWatchlistGuests(): Promise<WatchlistGuest[]> {
  const store = getSecurityStore();
  let liveGuests: WatchlistGuest[] = [];

  if (API_BASE_URL) {
    try {
      const res = await fetch(
        `${API_BASE_URL.replace(/\/$/, "")}/items/guests_hos?limit=100&sort=-id`,
        { headers: getDirectusHeaders(), cache: "no-store" }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          data?: Array<Record<string, unknown>>;
        };
        liveGuests = (json.data ?? []).map((row) => {
          const id = Number(row.id);
          const first = String(row.first_name ?? row.firstname ?? "").trim();
          const last = String(row.last_name ?? row.lastname ?? "").trim();
          const fullName =
            String(row.full_name ?? "").trim() ||
            [first, last].filter(Boolean).join(" ") ||
            `Guest #${id}`;
          const overlay = store.watchlistOverlay[id];
          const doNotRent =
            overlay !== undefined
              ? overlay.doNotRent
              : Boolean(row.do_not_rent);
          const securityNote =
            overlay !== undefined
              ? overlay.securityNote
              : typeof row.security_note === "string"
              ? row.security_note
              : null;

          return {
            id,
            fullName,
            email: String(row.email ?? ""),
            phone: String(row.phone ?? row.contact_number ?? ""),
            doNotRent,
            securityNote,
            flaggedAt: overlay?.flaggedAt ?? null,
            flaggedBy: overlay?.flaggedBy ?? null,
            lastRoomNumber: overlay?.lastRoomNumber ?? null,
          };
        });
      }
    } catch {
      // Fallback gracefully
    }
  }

  const merged = [...store.fallbackGuests];
  for (const g of liveGuests) {
    if (!merged.some((m) => m.id === g.id)) {
      merged.push(g);
    }
  }
  return merged;
}

export async function postDamageChargeToDirectus(params: {
  reservationId: number | null;
  incidentCode: string;
  amount: number;
  description: string;
  actorName: string;
}): Promise<{ postedToDirectus: boolean }> {
  if (!API_BASE_URL || !params.reservationId) {
    return { postedToDirectus: false };
  }
  try {
    const res = await fetch(
      `${API_BASE_URL.replace(/\/$/, "")}/items/guest_charges_hos`,
      {
        method: "POST",
        headers: getDirectusHeaders(),
        body: JSON.stringify({
          reservation_id: params.reservationId,
          description: `Security Damage Recovery (${params.incidentCode}): ${params.description}`,
          amount: params.amount,
          charge_type: "security_damage",
          posted_by: params.actorName,
          posted_at: new Date().toISOString(),
        }),
      }
    );
    return { postedToDirectus: res.ok };
  } catch {
    return { postedToDirectus: false };
  }
}

export async function buildSecuritySnapshot(
  role: SecurityRole
): Promise<SecurityModuleSnapshot> {
  const store = getSecurityStore();
  const nowMs = Date.now();

  const [rooms, reservations, allGuests, unified] = await Promise.all([
    fetchDirectusRooms(),
    fetchDirectusReservations(),
    fetchMergedWatchlistGuests(),
    fetchUnifiedSecurityRecords(),
  ]);

  if (unified.ok) {
    for (const p of unified.passes) {
      const idx = store.visitorPasses.findIndex((x) => x.passCode === p.passCode);
      if (idx >= 0) store.visitorPasses[idx] = p;
      else store.visitorPasses.unshift(p);
    }
    for (const inc of unified.incidents) {
      const idx = store.incidents.findIndex(
        (x) => x.incidentCode === inc.incidentCode
      );
      if (idx >= 0) store.incidents[idx] = inc;
      else store.incidents.unshift(inc);
    }
    for (const log of unified.patrolLogs) {
      if (
        !store.patrolLogs.some(
          (x) =>
            x.checkpointName === log.checkpointName &&
            x.scannedAt === log.scannedAt
        )
      ) {
        store.patrolLogs.unshift(log);
      }
    }
  }

  const passes = store.visitorPasses.map((p) => ({
    ...p,
    status: computeVisitorStatus(p, nowMs),
  }));

  const incidents = applyConfidentialityShieldToIncidents(store.incidents, role);
  const watchlistGuests = applyConfidentialityShieldToWatchlist(allGuests, role);
  const patrolCompliancePct = computePatrolCompliancePct(store.checkpoints);

  return {
    currentUserRole: role,
    canViewConfidential: canAccessConfidential(role),
    canManageWatchlistAndClose: canAuthorizeManagerActions(role),
    visitorPasses: passes,
    watchlistGuests,
    incidents,
    checkpoints: store.checkpoints,
    patrolLogs: store.patrolLogs,
    rooms,
    reservations,
    patrolCompliancePct,
    overdueVisitorCount: passes.filter((p) => p.status === "overdue").length,
    criticalOpenCount: incidents.filter(
      (i) => i.status !== "closed" && (i.severity === "critical" || i.category === "Medical" || i.category === "Fire/Safety")
    ).length,
  };
}
