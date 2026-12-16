import { NextResponse } from "next/server";
import { z } from "zod";
import {
  calcStayNights,
  canRoleBatchCheckIn,
  canRoleReconcileFolio,
  canRoleTransitionPreArrival,
  validateCsvRoomingRows,
} from "@/modules/hotel-operating-system/group-bookings/lib/group-engine";
import {
  API_BASE_URL,
  findDirectusGroupBlockByCode,
  getAuthActor,
  getDirectusHeaders,
  getGroupStore,
  getManilaBusinessDate,
  getManilaTimestamp,
  syncDirectusGroupBlock,
} from "@/modules/hotel-operating-system/group-bookings/lib/group-store";
import type {
  GroupBlockStatus,
  GroupRole,
} from "@/modules/hotel-operating-system/group-bookings/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const meaningfulReason = z
  .string()
  .trim()
  .min(3, "Reason must be at least 3 characters.")
  .max(300)
  .refine(
    (v) => /[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v),
    "Reason must include meaningful words (not only numbers or symbols)."
  );

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("transition"),
    role: z.enum(["Manager", "Supervisor", "Accounting"]),
    targetState: z.enum([
      "Inquiry",
      "Tentative Hold",
      "Definite / Confirmed",
      "In-House",
      "Checked Out",
      "Cancelled",
      "Released",
    ]),
    reason: z
      .string()
      .max(300)
      .refine(
        (v) => !v.trim() || (/[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v)),
        "Reason must include meaningful words."
      )
      .optional(),
  }),
  z.object({
    action: z.literal("extend_cutoff"),
    role: z.enum(["Manager", "Supervisor", "Accounting"]),
    reason: meaningfulReason,
  }),
  z.object({
    action: z.literal("enforce_cutoff"),
    role: z.enum(["Manager", "Supervisor", "Accounting"]),
  }),
  z.object({
    action: z.literal("reopen_block"),
    role: z.enum(["Manager", "Supervisor", "Accounting"]),
    reason: meaningfulReason,
  }),
  z.object({
    action: z.literal("toggle_routing"),
    role: z.enum(["Manager", "Supervisor", "Accounting"]),
  }),
  z.object({
    action: z.literal("mark_clean"),
    role: z.enum(["Manager", "Supervisor", "Accounting"]),
    resId: z.string().min(1),
  }),
  z.object({
    action: z.literal("remove_guest"),
    role: z.enum(["Manager", "Supervisor", "Accounting"]),
    resId: z.string().min(1),
  }),
  z.object({
    action: z.literal("batch_checkin"),
    role: z.enum(["Manager", "Supervisor", "Accounting"]),
  }),
  z.object({
    action: z.literal("settle_master_folio"),
    role: z.enum(["Manager", "Supervisor", "Accounting"]),
  }),
  z.object({
    action: z.literal("import_csv"),
    role: z.enum(["Manager", "Supervisor", "Accounting"]),
    rawCsv: z.string().min(1).max(1024 * 1024),
  }),
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const store = getGroupStore();
  const liveMatch = await findDirectusGroupBlockByCode(id, getManilaBusinessDate());
  const group = liveMatch?.groupBlock ?? store.groupBlocks.find((g) => g.id === id);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const payload = parsed.data;
  const role = payload.role as GroupRole;
  const nowTs = getManilaTimestamp();

  if (!group && id.startsWith("GRP-RES-") && API_BASE_URL) {
    const leadIdMatch = id.match(/^GRP-RES-(\d+)$/);
    const leadId = leadIdMatch ? Number(leadIdMatch[1]) : 0;
    if (leadId > 0) {
      const base = API_BASE_URL.replace(/\/$/, "");
      const headers = getDirectusHeaders();
      const leadRes = await fetch(
        `${base}/items/reservations_hos/${leadId}?fields=id,guest_id,check_in,check_out,status`,
        { headers, cache: "no-store" }
      );
      if (leadRes.ok) {
        const leadJson = (await leadRes.json()) as {
          data?: {
            id: number;
            guest_id?: number;
            check_in?: string;
            check_out?: string;
            status?: string;
          };
        };
        const lead = leadJson.data;
        if (lead && lead.guest_id) {
          const clusterFilter = JSON.stringify({
            _and: [
              { guest_id: { _eq: lead.guest_id } },
              { check_in: { _eq: lead.check_in } },
              { check_out: { _eq: lead.check_out } },
              { status: { _in: ["Pending", "Checked-In"] } },
            ],
          });
          const clusterRes = await fetch(
            `${base}/items/reservations_hos?limit=100&fields=id,status&filter=${encodeURIComponent(
              clusterFilter
            )}`,
            { headers, cache: "no-store" }
          );
          const clusterRows = clusterRes.ok
            ? ((await clusterRes.json()) as { data?: Array<{ id: number; status: string }> })
                .data || []
            : [];
          const clusterIds = clusterRows.map((r) => r.id);

          if (clusterIds.length > 0) {
            if (payload.action === "transition" && payload.targetState === "Cancelled") {
              if (!canRoleTransitionPreArrival(role)) {
                return NextResponse.json(
                  { error: "Only Managers can cancel group allotments." },
                  { status: 403 }
                );
              }
              const itemsRes = await fetch(
                `${base}/items/reservation_items_hos?limit=-1&fields=room_id&filter=${encodeURIComponent(
                  JSON.stringify({ reservation_id: { _in: clusterIds } })
                )}`,
                { headers, cache: "no-store" }
              );
              const assignedRoomIds = new Set<number>();
              if (itemsRes.ok) {
                const itemsJson = (await itemsRes.json()) as {
                  data?: Array<{ room_id?: number | null }>;
                };
                for (const it of itemsJson.data || []) {
                  if (it.room_id) assignedRoomIds.add(it.room_id);
                }
              }
              await Promise.all([
                ...clusterIds.map((rid) =>
                  fetch(`${base}/items/reservations_hos/${rid}`, {
                    method: "PATCH",
                    headers,
                    body: JSON.stringify({ status: "Cancelled" }),
                  })
                ),
                ...Array.from(assignedRoomIds).map((roomId) =>
                  fetch(`${base}/items/rooms_hos/${roomId}`, {
                    method: "PATCH",
                    headers,
                    body: JSON.stringify({ operational_status_id: 1 }),
                  })
                ),
              ]);
              return NextResponse.json({
                success: true,
                data: { id, status: "Cancelled" },
              });
            }

            if (payload.action === "transition" && payload.targetState === "Checked Out") {
              const checkedInIds = clusterRows
                .filter((r) => r.status === "Checked-In")
                .map((r) => r.id);
              const itemsRes = await fetch(
                `${base}/items/reservation_items_hos?limit=-1&fields=room_id&filter=${encodeURIComponent(
                  JSON.stringify({ reservation_id: { _in: checkedInIds } })
                )}`,
                { headers, cache: "no-store" }
              );
              const assignedRoomIds = new Set<number>();
              if (itemsRes.ok) {
                const itemsJson = (await itemsRes.json()) as {
                  data?: Array<{ room_id?: number | null }>;
                };
                for (const it of itemsJson.data || []) {
                  if (it.room_id) assignedRoomIds.add(it.room_id);
                }
              }
              await Promise.all([
                ...checkedInIds.map((rid) =>
                  fetch(`${base}/items/reservations_hos/${rid}`, {
                    method: "PATCH",
                    headers,
                    body: JSON.stringify({ status: "Checked-Out" }),
                  })
                ),
                ...Array.from(assignedRoomIds).map((roomId) =>
                  fetch(`${base}/items/rooms_hos/${roomId}`, {
                    method: "PATCH",
                    headers,
                    body: JSON.stringify({
                      operational_status_id: 1,
                      housekeeping_status_id: 2,
                    }),
                  })
                ),
              ]);
              return NextResponse.json({
                success: true,
                data: { id, status: "Checked Out" },
              });
            }

            if (payload.action === "remove_guest") {
              const resNumMatch = payload.resId.match(/\d+/);
              const targetResId = resNumMatch ? Number(resNumMatch[0]) : 0;
              const targetRow = clusterRows.find((r) => r.id === targetResId);
              if (!targetRow) {
                return NextResponse.json(
                  { error: "Reservation not found in group." },
                  { status: 404 }
                );
              }
              const nextStatus =
                targetRow.status === "Checked-In" ? "Checked-Out" : "Cancelled";
              const itemsRes = await fetch(
                `${base}/items/reservation_items_hos?limit=10&fields=room_id&filter=${encodeURIComponent(
                  JSON.stringify({ reservation_id: { _eq: targetResId } })
                )}`,
                { headers, cache: "no-store" }
              );
              const itemsJson = itemsRes.ok
                ? ((await itemsRes.json()) as { data?: Array<{ room_id?: number | null }> })
                : { data: [] };
              const roomIds = Array.from(
                new Set(
                  (itemsJson.data || [])
                    .map((i) => i.room_id)
                    .filter((x): x is number => Boolean(x))
                )
              );
              await Promise.all([
                fetch(`${base}/items/reservations_hos/${targetResId}`, {
                  method: "PATCH",
                  headers,
                  body: JSON.stringify({ status: nextStatus }),
                }),
                ...roomIds.map((roomId) =>
                  fetch(`${base}/items/rooms_hos/${roomId}`, {
                    method: "PATCH",
                    headers,
                    body: JSON.stringify({
                      operational_status_id: 1,
                      ...(nextStatus === "Checked-Out"
                        ? { housekeeping_status_id: 2 }
                        : {}),
                    }),
                  })
                ),
              ]);
              return NextResponse.json({
                success: true,
                data: { id, removedResId: payload.resId },
              });
            }
          }
        }
      }
    }
  }

  if (!group) {
    return NextResponse.json({ error: "Group block not found." }, { status: 404 });
  }

  async function respondWithSync(resBody: Record<string, unknown>) {
    if (liveMatch && group) {
      const synced = await syncDirectusGroupBlock(liveMatch.rowId, group);
      if (!synced.ok) {
        return NextResponse.json({ error: synced.error }, { status: 502 });
      }
    }
    return NextResponse.json(resBody);
  }

  const isClosedBlock =
    group.status === "Cancelled" || group.status === "Checked Out";

  if (payload.action === "transition") {
    if (isClosedBlock) {
      return NextResponse.json(
        {
          error: `Group block ${group.id} is already "${group.status}" and cannot be transitioned.`,
        },
        { status: 409 }
      );
    }
    const nextState = payload.targetState as GroupBlockStatus;
    if (
      ["Inquiry", "Tentative Hold", "Definite / Confirmed", "Cancelled"].includes(
        nextState
      ) &&
      !canRoleTransitionPreArrival(role)
    ) {
      return NextResponse.json(
        {
          error:
            "Permission Denied: Only Sales / Reservations Managers can change pre-arrival block states.",
        },
        { status: 403 }
      );
    }

    if (nextState === "Cancelled" && !payload.reason?.trim()) {
      return NextResponse.json(
        { error: "Mandatory audit reason is required to cancel a group block." },
        { status: 400 }
      );
    }

    group.status = nextState;
    if (nextState === "Checked Out") {
      group.roomingList.forEach((r) => {
        r.status = "Checked Out";
      });
    }
    group.auditLogs.push({
      timestamp: nowTs,
      actor: `${role} (${auth.actorName})`,
      action: `Transitioned to ${nextState}`,
      reason: payload.reason?.trim() || `Status updated to ${nextState}`,
    });
    return respondWithSync({ success: true, data: group });
  }

  if (payload.action === "extend_cutoff") {
    if (isClosedBlock) {
      return NextResponse.json(
        { error: `Cannot extend cutoff on a ${group.status} group block.` },
        { status: 409 }
      );
    }
    if (!canRoleTransitionPreArrival(role)) {
      return NextResponse.json(
        {
          error:
            "Permission Denied: Only an authorized Sales/Reservations Manager can extend a cutoff date.",
        },
        { status: 403 }
      );
    }
    const base = new Date(group.cutoffDate);
    const shifted = new Date(
      (Number.isNaN(base.getTime()) ? Date.now() : base.getTime()) +
        5 * 86_400_000
    )
      .toISOString()
      .split("T")[0];
    if (shifted >= group.arrivalDate) {
      return NextResponse.json(
        {
          error: `Extended cutoff (${shifted}) must remain before arrival date (${group.arrivalDate}).`,
        },
        { status: 400 }
      );
    }
    group.cutoffDate = shifted;
    group.auditLogs.push({
      timestamp: nowTs,
      actor: `${role} (${auth.actorName})`,
      action: `Extended Cutoff Date to ${group.cutoffDate}`,
      reason: payload.reason.trim(),
    });
    return respondWithSync({ success: true, data: group });
  }

  if (payload.action === "enforce_cutoff") {
    if (isClosedBlock) {
      return NextResponse.json(
        { error: `Cannot enforce cutoff on a ${group.status} group block.` },
        { status: 409 }
      );
    }
    const releasedCount = Math.max(
      0,
      group.allottedRooms - group.roomingList.length
    );
    group.allottedRooms = group.roomingList.length;
    group.status =
      group.roomingList.length === 0 ? "Released" : "Definite / Confirmed";
    group.auditLogs.push({
      timestamp: nowTs,
      actor: `${role} (${auth.actorName})`,
      action: "Released Unassigned Cutoff Rooms",
      reason: `Returned ${releasedCount} unassigned rooms to public/OTA inventory.`,
    });
    return respondWithSync({
      success: true,
      data: group,
      releasedCount,
    });
  }

  if (payload.action === "reopen_block") {
    if (group.status !== "Released") {
      return NextResponse.json(
        {
          error: `Only Released blocks can be reopened (current status: ${group.status}).`,
        },
        { status: 409 }
      );
    }
    if (!canRoleTransitionPreArrival(role)) {
      return NextResponse.json(
        {
          error:
            "Only HOS Operations Managers can reopen released group blocks.",
        },
        { status: 403 }
      );
    }
    group.status = "Definite / Confirmed";
    group.allottedRooms += 5;
    const arrMs = new Date(`${group.arrivalDate}T00:00:00Z`).getTime();
    group.cutoffDate = Number.isNaN(arrMs)
      ? group.cutoffDate
      : new Date(arrMs - 86_400_000).toISOString().split("T")[0];
    group.auditLogs.push({
      timestamp: nowTs,
      actor: `${role} (${auth.actorName})`,
      action: "Reopened Block (+5 rooms)",
      reason: payload.reason.trim(),
    });
    return respondWithSync({ success: true, data: group });
  }

  if (payload.action === "toggle_routing") {
    group.routingRule = group.routingRule.startsWith("Room & Tax")
      ? "All Charges (Room + Incidentals) → Master Folio"
      : "Room & Tax → Master Folio | Incidentals → Individual Folio";
    return respondWithSync({ success: true, data: group });
  }

  if (payload.action === "mark_clean") {
    const guest = group.roomingList.find((r) => r.id === payload.resId);
    if (!guest) {
      return NextResponse.json({ error: "Guest record not found." }, { status: 404 });
    }
    guest.roomCleanStatus = "Clean";
    return respondWithSync({ success: true, data: group, guest });
  }

  if (payload.action === "remove_guest") {
    if (isClosedBlock) {
      return NextResponse.json(
        { error: `Cannot remove guests from a ${group.status} group block.` },
        { status: 409 }
      );
    }
    const guest = group.roomingList.find((r) => r.id === payload.resId);
    if (!guest) {
      return NextResponse.json({ error: "Guest record not found." }, { status: 404 });
    }
    group.roomingList = group.roomingList.filter((r) => r.id !== payload.resId);
    group.auditLogs.push({
      timestamp: nowTs,
      actor: `${role} (${auth.actorName})`,
      action: "Early Departure / Cancel",
      reason: `Removed ${guest.firstName} ${guest.lastName} (${guest.id}) while preserving Master Folio totals.`,
    });
    return respondWithSync({ success: true, data: group, removedGuest: guest });
  }

  if (payload.action === "batch_checkin") {
    if (!canRoleBatchCheckIn(role)) {
      return NextResponse.json(
        {
          error:
            "Permission Denied: Only Front Desk Supervisors or Managers can execute Batch Check-In.",
        },
        { status: 403 }
      );
    }
    if (group.roomingList.length === 0) {
      return NextResponse.json(
        { error: "Cannot batch check-in an empty rooming list." },
        { status: 400 }
      );
    }
    const dirtyOrUnassigned = group.roomingList.filter(
      (r) => !r.roomNumber || r.roomCleanStatus === "Dirty"
    );
    if (dirtyOrUnassigned.length > 0) {
      return NextResponse.json(
        {
          error: `${dirtyOrUnassigned.length} room(s) are Dirty or unassigned. Mark clean before batch check-in.`,
        },
        { status: 409 }
      );
    }
    if (group.status !== "Definite / Confirmed") {
      return NextResponse.json(
        { error: "Block must be Definite / Confirmed before Batch Check-In." },
        { status: 400 }
      );
    }

    group.status = "In-House";
    group.roomingList.forEach((r) => {
      r.status = "Checked In";
    });
    group.auditLogs.push({
      timestamp: nowTs,
      actor: `${role} (${auth.actorName})`,
      action: "Executed Batch Check-In",
      reason: `Checked in ${group.roomingList.length} rooms.`,
    });
    return respondWithSync({ success: true, data: group });
  }

  if (payload.action === "settle_master_folio") {
    if (group.status === "Cancelled" || group.status === "Inquiry") {
      return NextResponse.json(
        {
          error: `Cannot settle Master Folio for a "${group.status}" group block.`,
        },
        { status: 409 }
      );
    }
    if (store.folioPostings.some((p) => p.sourceBookingId === group.id)) {
      return NextResponse.json(
        {
          error: `Master Folio for ${group.id} has already been settled.`,
        },
        { status: 409 }
      );
    }
    if (!canRoleReconcileFolio(role)) {
      return NextResponse.json(
        {
          error:
            "Permission Denied: Only Accounting or HOS Managers can reconcile Master Folios.",
        },
        { status: 403 }
      );
    }
    const isAllMaster = group.routingRule.startsWith("All Charges");
    const totalIncidentals = group.roomingList.reduce(
      (acc, r) => acc + r.incidentals,
      0
    );
    const amount = isAllMaster
      ? group.masterFolioTotal + totalIncidentals
      : group.masterFolioTotal;

    const posting = {
      folioId: `MFOL-${Math.floor(1000 + Math.random() * 9000)}`,
      sourceBookingId: group.id,
      targetAccount: `${group.name} (Master Folio)`,
      description: `Group Block Settlement (${group.roomingList.length} rooms • ${group.routingRule})`,
      amount,
      settlementType: "Master Folio Split Routed",
      timestamp: nowTs,
    };
    store.folioPostings.unshift(posting);
    group.auditLogs.push({
      timestamp: nowTs,
      actor: `${role} (${auth.actorName})`,
      action: "Reconciled Master Folio",
      reason: `Posted ₱${amount.toLocaleString()} (${posting.folioId})`,
    });
    return respondWithSync({ success: true, data: { group, posting } });
  }

  // action === 'import_csv'
  if (isClosedBlock) {
    return NextResponse.json(
      { error: `Cannot import guests into a ${group.status} group block.` },
      { status: 409 }
    );
  }
  const result = validateCsvRoomingRows(payload.rawCsv, group);
  if (result.validRows.length > 0) {
    group.roomingList.push(...result.validRows);
    const nights = calcStayNights(group.arrivalDate, group.departureDate);
    group.masterFolioTotal +=
      result.validRows.length * group.negotiatedRate * nights;
    group.auditLogs.push({
      timestamp: nowTs,
      actor: `${role} (${auth.actorName})`,
      action: "CSV Rooming Import",
      reason: `Imported ${result.validRows.length} valid guest(s); flagged ${result.rowErrors.length} error(s).`,
    });
  }

  return respondWithSync({
    success: true,
    data: {
      group,
      validCount: result.validRows.length,
      rowErrors: result.rowErrors,
    },
  });
}
