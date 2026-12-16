import { NextResponse } from "next/server";
import { z } from "zod";
import { canRoleTransitionPreArrival } from "@/modules/hotel-operating-system/group-bookings/lib/group-engine";
import {
  API_BASE_URL,
  fetchDirectusGroupBlocks,
  getAuthActor,
  getDirectusHeaders,
  getGroupStore,
  getManilaBusinessDate,
  getManilaTimestamp,
  mapDirectusGroupBlockRow,
  toDirectusGroupBlockPayload,
} from "@/modules/hotel-operating-system/group-bookings/lib/group-store";
import type {
  GroupBlock,
  GroupBlockStatus,
  GroupRole,
} from "@/modules/hotel-operating-system/group-bookings/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createBlockSchema = z.object({
  role: z.enum(["Manager", "Supervisor", "Accounting"]).default("Manager"),
  name: z
    .string()
    .trim()
    .min(2, "Group name must be at least 2 characters.")
    .max(160, "Group name cannot exceed 160 characters.")
    .refine(
      (v) => /[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v),
      "Group name must include meaningful words (not only numbers or symbols)."
    ),
  status: z
    .enum(["Inquiry", "Tentative Hold", "Definite / Confirmed"])
    .default("Definite / Confirmed"),
  allottedRooms: z.coerce
    .number()
    .int("Allotments must be a whole number.")
    .min(5, "Allotments must be at least 5 rooms.")
    .max(500, "Allotments cannot exceed 500 rooms."),
  negotiatedRate: z.coerce
    .number()
    .min(500, "Rate / Night must be at least ₱500.")
    .max(500000, "Rate / Night cannot exceed ₱500,000."),
  roomTypeMix: z
    .string()
    .trim()
    .min(2, "Room type mix is required.")
    .max(160, "Room type mix cannot exceed 160 characters.")
    .refine(
      (v) => /[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v),
      "Room type mix must include room names (not only numbers)."
    ),
  depositPaid: z.coerce
    .number()
    .min(0, "Deposit cannot be negative.")
    .max(200000, "Deposit cannot exceed ₱200,000."),
  arrivalDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Arrival date must be YYYY-MM-DD."),
  departureDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Departure date must be YYYY-MM-DD."),
  cutoffDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Cutoff date must be YYYY-MM-DD."),
  routingRule: z
    .string()
    .trim()
    .min(1, "Folio split routing rule is required.")
    .max(200, "Routing rule cannot exceed 200 characters."),
});

async function fetchSyncedMultiRoomReservationGroups(): Promise<GroupBlock[]> {
  if (!API_BASE_URL) return [];
  const base = API_BASE_URL.replace(/\/$/, "");
  const headers = getDirectusHeaders();

  try {
    const resFilter = JSON.stringify({
      status: { _in: ["Pending", "Checked-In"] },
    });
    const res = await fetch(
      `${base}/items/reservations_hos?limit=250&sort=id&fields=id,check_in,check_out,status,guest_id.id,guest_id.first_name,guest_id.last_name,guest_id.email&filter=${encodeURIComponent(
        resFilter
      )}`,
      { headers, cache: "no-store", signal: AbortSignal.timeout(5000) }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: Array<{
        id: number;
        check_in?: string;
        check_out?: string;
        status?: string;
        guest_id?: {
          id?: number;
          first_name?: string;
          last_name?: string;
          email?: string;
        };
      }>;
    };
    const rows = json.data || [];
    if (rows.length < 2) return [];

    const resIds = rows.map((r) => r.id);
    const itemByResId = new Map<
      number,
      {
        roomNumber: string;
        roomType: string;
        rate: number;
        cleanStatus: "Clean" | "Dirty";
      }
    >();

    const itemsRes = await fetch(
      `${base}/items/reservation_items_hos?limit=-1&fields=reservation_id,rate_per_night,room_id.room_number,room_id.housekeeping_status_id,room_id.type_id.name,room_id.type_id.base_price&filter=${encodeURIComponent(
        JSON.stringify({ reservation_id: { _in: resIds } })
      )}`,
      { headers, cache: "no-store", signal: AbortSignal.timeout(5000) }
    );
    if (itemsRes.ok) {
      const itemsJson = (await itemsRes.json()) as {
        data?: Array<{
          reservation_id?: number;
          rate_per_night?: number;
          room_id?: {
            room_number?: string;
            housekeeping_status_id?: number;
            type_id?: { name?: string; base_price?: number };
          };
        }>;
      };
      for (const it of itemsJson.data || []) {
        if (!it.reservation_id) continue;
        itemByResId.set(it.reservation_id, {
          roomNumber: it.room_id?.room_number || "Unassigned",
          roomType: it.room_id?.type_id?.name || "Standard Room",
          rate: Number(it.rate_per_night ?? it.room_id?.type_id?.base_price ?? 0),
          cleanStatus:
            it.room_id?.housekeeping_status_id === 1 ? "Clean" : "Dirty",
        });
      }
    }

    const clusters = new Map<string, typeof rows>();
    for (const r of rows) {
      const first = (r.guest_id?.first_name || "").trim();
      const last = (r.guest_id?.last_name || "").trim();
      const fullName = `${first} ${last}`.trim();
      if (!fullName) continue;
      const key = `${fullName.toLowerCase()}|${r.check_in || ""}|${
        r.check_out || ""
      }`;
      const list = clusters.get(key) || [];
      list.push(r);
      clusters.set(key, list);
    }

    const syncedGroups: GroupBlock[] = [];
    for (const cluster of clusters.values()) {
      if (cluster.length < 2) continue;
      const sorted = [...cluster].sort((a, b) => a.id - b.id);
      const lead = sorted[0];
      const firstName = (lead.guest_id?.first_name || "").trim();
      const lastName = (lead.guest_id?.last_name || "").trim();
      const guestName = `${firstName} ${lastName}`.trim();
      const arrivalDate = lead.check_in || getManilaBusinessDate();
      const departureDate = lead.check_out || arrivalDate;
      const allCheckedIn = sorted.every((r) => r.status === "Checked-In");
      const typeNames = Array.from(
        new Set(
          sorted.map(
            (r) => itemByResId.get(r.id)?.roomType || "Standard Room"
          )
        )
      );
      const firstRate = itemByResId.get(lead.id)?.rate || 0;

      syncedGroups.push({
        id: `GRP-RES-${lead.id}`,
        name: `${guestName} (Multi-Room)`,
        status: allCheckedIn ? "In-House" : "Definite / Confirmed",
        arrivalDate,
        departureDate,
        cutoffDate: arrivalDate,
        allottedRooms: sorted.length,
        roomTypeMix: typeNames.join(", "),
        depositPaid: 0,
        negotiatedRate: firstRate,
        routingRule: "Room + Tax to Lead Guest / Incidentals to Individual",
        masterFolioTotal: 0,
        incidentalFolioTotal: 0,
        auditLogs: [
          {
            timestamp: getManilaTimestamp(),
            actor: "System Sync",
            action: "Synced Multi-Room Reservation",
            reason: `Auto-grouped ${sorted.length} rooms (RES-${lead.id}–RES-${
              sorted[sorted.length - 1].id
            })`,
          },
        ],
        roomingList: sorted.map((r) => {
          const meta = itemByResId.get(r.id);
          return {
            id: `RES-${r.id}`,
            firstName: (r.guest_id?.first_name || firstName).trim(),
            lastName: (r.guest_id?.last_name || lastName).trim(),
            email: r.guest_id?.email || "",
            roomType: meta?.roomType || "Standard Room",
            roomNumber: meta?.roomNumber || "Unassigned",
            roomCleanStatus: meta?.cleanStatus || "Clean",
            checkIn: r.check_in || arrivalDate,
            checkOut: r.check_out || departureDate,
            status: r.status === "Checked-In" ? "Checked In" : "Assigned",
            incidentals: 0,
          };
        }),
      });
    }

    return syncedGroups;
  } catch {
    return [];
  }
}

export async function GET() {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const store = getGroupStore();
  const today = getManilaBusinessDate();
  const [live, multiRoomGroups] = await Promise.all([
    fetchDirectusGroupBlocks(today),
    fetchSyncedMultiRoomReservationGroups(),
  ]);

  const baseBlocks = live.ok ? live.groupBlocks : store.groupBlocks;
  const existingIds = new Set(baseBlocks.map((b) => b.id));
  const mergedBlocks = [
    ...baseBlocks,
    ...multiRoomGroups.filter((g) => !existingIds.has(g.id)),
  ];

  return NextResponse.json({
    success: true,
    data: {
      groupBlocks: mergedBlocks,
      folioPostings: store.folioPostings,
      meta: {
        businessDate: today,
        directusGroupsMode: live.ok ? "live" : "fallback",
      },
    },
  });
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

  const parsed = createBlockSchema.safeParse(body);
  if (!parsed.success) {
    const flat = parsed.error.flatten();
    const fieldErrors: Record<string, string> = {};
    for (const [key, msgs] of Object.entries(flat.fieldErrors)) {
      if (msgs && msgs.length > 0) fieldErrors[key] = msgs[0];
    }
    const firstMsg =
      Object.values(fieldErrors)[0] ||
      flat.formErrors[0] ||
      "Validation failed.";
    return NextResponse.json(
      { error: firstMsg, fieldErrors, details: flat },
      { status: 400 }
    );
  }

  const input = parsed.data;
  if (!canRoleTransitionPreArrival(input.role as GroupRole)) {
    return NextResponse.json(
      {
        error:
          "Permission Denied: Only Sales / Reservations Managers can create new group blocks.",
      },
      { status: 403 }
    );
  }

  if (
    input.arrivalDate < "2025-01-01" ||
    input.arrivalDate > "2028-12-31" ||
    input.departureDate < "2025-01-01" ||
    input.departureDate > "2028-12-31" ||
    input.cutoffDate < "2025-01-01" ||
    input.cutoffDate > "2028-12-31"
  ) {
    return NextResponse.json(
      {
        error: "Dates must be between 2025-01-01 and 2028-12-31.",
        fieldErrors: { arrivalDate: "Dates must be between 2025 and 2028." },
      },
      { status: 400 }
    );
  }

  const todayManila = new Date(Date.now() + 8 * 3600_000)
    .toISOString()
    .split("T")[0];
  if (input.arrivalDate < todayManila) {
    return NextResponse.json(
      {
        error: "Arrival date cannot be in the past.",
        fieldErrors: { arrivalDate: "Arrival date cannot be in the past." },
      },
      { status: 400 }
    );
  }

  if (input.arrivalDate >= input.departureDate) {
    return NextResponse.json(
      {
        error: "Departure date must be after arrival date.",
        fieldErrors: { departureDate: "Departure date must be after arrival date." },
      },
      { status: 400 }
    );
  }

  if (input.cutoffDate >= input.arrivalDate) {
    return NextResponse.json(
      {
        error: "Cutoff date must be before arrival date.",
        fieldErrors: { cutoffDate: "Cutoff date must be before arrival date." },
      },
      { status: 400 }
    );
  }

  const store = getGroupStore();
  const live = await fetchDirectusGroupBlocks(input.arrivalDate);
  const existingBlocks = live.ok ? live.groupBlocks : store.groupBlocks;
  const candidateId = `GRP-2026-${String(existingBlocks.length + 1).padStart(2, "0")}`;
  const blockCode = existingBlocks.some((b) => b.id === candidateId)
    ? `GRP-2026-${Date.now().toString().slice(-4)}`
    : candidateId;

  const newBlock: GroupBlock = {
    id: blockCode,
    name: input.name.trim(),
    status: input.status as GroupBlockStatus,
    arrivalDate: input.arrivalDate,
    departureDate: input.departureDate,
    cutoffDate: input.cutoffDate,
    allottedRooms: input.allottedRooms,
    roomTypeMix: input.roomTypeMix.trim(),
    depositPaid: input.depositPaid,
    negotiatedRate: input.negotiatedRate,
    routingRule: input.routingRule,
    masterFolioTotal: 0,
    incidentalFolioTotal: 0,
    auditLogs: [
      {
        timestamp: getManilaTimestamp(),
        actor: `${input.role} (${auth.actorName})`,
        action: "Created Group Block",
        reason: `Held ${input.allottedRooms} rooms (${input.status})`,
      },
    ],
    roomingList: [],
  };

  if (live.ok && API_BASE_URL) {
    const res = await fetch(`${API_BASE_URL}/items/group_blocks_hos`, {
      method: "POST",
      headers: getDirectusHeaders(),
      body: JSON.stringify(toDirectusGroupBlockPayload(newBlock)),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return NextResponse.json(
        { error: `Directus save failed (${res.status}): ${errText || res.statusText}` },
        { status: 502 }
      );
    }
    const createdJson = (await res.json().catch(() => null)) as {
      data?: Record<string, unknown>;
    } | null;
    const saved = createdJson?.data
      ? mapDirectusGroupBlockRow(createdJson.data, input.arrivalDate, 0)
      : newBlock;
    return NextResponse.json({ success: true, data: saved }, { status: 201 });
  }

  store.groupBlocks.unshift(newBlock);
  return NextResponse.json({ success: true, data: newBlock }, { status: 201 });
}
