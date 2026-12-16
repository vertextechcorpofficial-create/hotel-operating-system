import { NextResponse } from "next/server";
import { z } from "zod";
import {
  NEXT_LAUNDRY_TRANSITIONS,
  calculateLaundryOrderTotal,
  canDeleteLaundryOrder,
  canRolePerformSupervisorOverride,
  canRoleTransitionLaundryStatus,
} from "@/modules/hotel-operating-system/laundry-dispatch/lib/laundry-engine";
import {
  API_BASE_URL,
  deleteDirectusLaundryOrder,
  findDirectusLaundryOrderByCode,
  getAuthActor,
  getDirectusHeaders,
  getLaundryStore,
  getManilaBusinessDate,
  getManilaTimeLabel,
  getManilaTimestamp,
  syncDirectusLaundryOrder,
} from "@/modules/hotel-operating-system/laundry-dispatch/lib/laundry-store";
import type {
  LaundryOrder,
  LaundryRole,
} from "@/modules/hotel-operating-system/laundry-dispatch/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roleSchema = z
  .enum([
    "Laundry Supervisor",
    "Valet Runner",
    "Front Desk Supervisor",
    "Revenue Manager",
    "Sales Manager",
    "System Admin",
  ])
  .default("Laundry Supervisor");

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("advance"),
    role: roleSchema,
  }),
  z.object({
    action: z.literal("post_folio"),
    role: roleSchema,
  }),
  z.object({
    action: z.literal("expedite"),
    role: roleSchema,
  }),
  z.object({
    action: z.literal("reopen"),
    role: roleSchema,
    reason: z.string().trim().min(3).max(300),
  }),
  z.object({
    action: z.literal("damage_credit"),
    role: roleSchema,
    reason: z.string().trim().min(3).max(300),
  }),
]);

const deleteSchema = z.object({
  role: roleSchema,
});

function postValetChargeInternal(
  store: ReturnType<typeof getLaundryStore>,
  order: LaundryOrder
): { ok: true; amount: number } | { ok: false; error: string } {
  if (order.category === "LINEN") {
    return {
      ok: false,
      error: "Hotel Bulk Linen batches are non-billable and cannot post to folios.",
    };
  }
  if (order.billedToFolio) {
    return {
      ok: false,
      error: `Duplicate billing prevented: ${order.id} is already posted to folios_hos.`,
    };
  }

  const amount = calculateLaundryOrderTotal(order);
  order.billedToFolio = true;
  store.folios.unshift({
    id: `FOL-${store.nextFolioNum++}`,
    account: order.roomOrDept,
    source: `Valet Laundry (${order.id} • ${order.tier})`,
    amount,
    status: "Posted",
    timestamp: getManilaTimeLabel(),
  });
  return { ok: true, amount };
}

async function mirrorValetChargeToDirectus(
  order: LaundryOrder,
  amount: number,
  description: string
): Promise<void> {
  if (!API_BASE_URL || amount === 0) return;
  try {
    const headers = getDirectusHeaders();
    const roomToken = order.roomOrDept.replace(/^room\s*/i, "").trim();
    let matchedReservationId: number | null = null;
    if (roomToken) {
      const itemRes = await fetch(
        `${API_BASE_URL}/items/reservation_items_hos?filter[room_id][room_number][_eq]=${encodeURIComponent(
          roomToken
        )}&filter[reservation_id][status][_eq]=Checked-In&fields=reservation_id&limit=1`,
        { headers, signal: AbortSignal.timeout(4000) }
      );
      if (itemRes.ok) {
        const itemJson = (await itemRes.json()) as {
          data?: Array<{ reservation_id?: number | { id?: number } }>;
        };
        const first = itemJson.data?.[0]?.reservation_id;
        matchedReservationId =
          typeof first === "number" ? first : first?.id ?? null;
      }
    }
    await fetch(`${API_BASE_URL}/items/guest_charges_hos`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        ...(matchedReservationId ? { reservation_id: matchedReservationId } : {}),
        charge_type: "LAUNDRY_VALET",
        description,
        amount,
        charge_date: getManilaBusinessDate(),
      }),
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    // Non-blocking folio mirror write
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const store = getLaundryStore();
  const liveMatch = await findDirectusLaundryOrderByCode(id);
  const order = liveMatch?.order ?? store.orders.find((o) => o.id === id);
  if (!order) {
    return NextResponse.json({ error: "Laundry ticket not found." }, { status: 404 });
  }

  async function respondWithSync(resBody: Record<string, unknown>) {
    if (liveMatch && order) {
      const synced = await syncDirectusLaundryOrder(liveMatch.rowId, order);
      if (!synced.ok) {
        return NextResponse.json({ error: synced.error }, { status: 502 });
      }
    }
    return NextResponse.json(resBody);
  }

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

  const input = parsed.data;
  const actorLabel = `${input.role} (${auth.actorName})`;

  switch (input.action) {
    case "advance": {
      if (!canRoleTransitionLaundryStatus(input.role as LaundryRole)) {
        return NextResponse.json(
          {
            error: `Role "${input.role}" cannot transition laundry order states.`,
          },
          { status: 403 }
        );
      }

      const nextStatus = NEXT_LAUNDRY_TRANSITIONS[order.status];
      if (!nextStatus) {
        return NextResponse.json(
          { error: `Ticket ${order.id} is already in "${order.status}".` },
          { status: 400 }
        );
      }

      const prevStatus = order.status;
      order.status = nextStatus;

      if (order.category === "LINEN" && nextStatus === "Delivered") {
        const movedQty = order.items.reduce((sum, i) => sum + Math.max(0, i.qty), 0);
        const firstItemName = (order.items[0]?.name || "").toLowerCase();
        const stockIdx = store.linenStock.findIndex((s) =>
          firstItemName.includes(s.item.toLowerCase().split(" ")[0])
        );
        const targetStock = store.linenStock[stockIdx >= 0 ? stockIdx : 0];
        if (targetStock && movedQty > 0) {
          targetStock.clean += movedQty;
          targetStock.inWash = Math.max(0, targetStock.inWash - movedQty);
        }

        if (API_BASE_URL && movedQty > 0) {
          try {
            const linenRes = await fetch(
              `${API_BASE_URL}/items/linen_inventory_hos?limit=50&filter[category][_eq]=Linens`,
              {
                headers: getDirectusHeaders(),
                cache: "no-store",
                signal: AbortSignal.timeout(4000),
              }
            );
            if (linenRes.ok) {
              const linenJson = (await linenRes.json()) as {
                data?: Array<{
                  id: number;
                  name?: string;
                  clean_stock?: number;
                  soiled_stock?: number;
                  par_level?: number;
                }>;
              };
              const rows = linenJson.data || [];
              const matched =
                rows.find((r) =>
                  firstItemName.includes(
                    String(r.name || "").toLowerCase().split(" ")[0]
                  )
                ) ?? rows[0];
              if (matched) {
                const nextClean = Number(matched.clean_stock ?? 0) + movedQty;
                const nextSoiled = Math.max(
                  0,
                  Number(matched.soiled_stock ?? 0) - movedQty
                );
                const par = Number(matched.par_level ?? 0);
                await fetch(
                  `${API_BASE_URL}/items/linen_inventory_hos/${matched.id}`,
                  {
                    method: "PATCH",
                    headers: getDirectusHeaders(),
                    body: JSON.stringify({
                      clean_stock: nextClean,
                      soiled_stock: nextSoiled,
                      status: nextClean < par ? "Low Par Alert" : "In Stock",
                    }),
                  }
                );
              }
            }
          } catch {
            // Non-fatal: in-memory linenStock already updated
          }
        }
      }

      let folioPostedMessage = "";
      if (
        order.category === "VALET" &&
        (nextStatus === "Quality Check / Ready" || nextStatus === "Delivered") &&
        !order.billedToFolio
      ) {
        const res = postValetChargeInternal(store, order);
        if (res.ok) {
          await mirrorValetChargeToDirectus(
            order,
            res.amount,
            `Laundry Valet ${order.id} (${order.roomOrDept})`
          );
          folioPostedMessage = ` Auto-posted ₱${res.amount.toLocaleString()} to folios_hos.`;
        }
      }

      order.auditLogs.unshift({
        timestamp: getManilaTimestamp(),
        actor: actorLabel,
        action: "Status Transition",
        prev: prevStatus,
        next: nextStatus,
      });

      return respondWithSync({
        success: true,
        message: `Ticket ${order.id} transitioned to "${nextStatus}".${folioPostedMessage}`,
        tone: "success",
      });
    }

    case "post_folio": {
      if (!canRoleTransitionLaundryStatus(input.role as LaundryRole)) {
        return NextResponse.json(
          { error: `Role "${input.role}" cannot post valet charges.` },
          { status: 403 }
        );
      }
      const res = postValetChargeInternal(store, order);
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: 400 });
      }
      await mirrorValetChargeToDirectus(
        order,
        res.amount,
        `Laundry Valet ${order.id} (${order.roomOrDept})`
      );
      order.auditLogs.unshift({
        timestamp: getManilaTimestamp(),
        actor: actorLabel,
        action: "Manual Folio Posting",
        prev: "Unbilled",
        next: `Posted ₱${res.amount.toLocaleString()}`,
      });
      return respondWithSync({
        success: true,
        message: `Posted ₱${res.amount.toLocaleString()} for ${order.id} to folios_hos.`,
        tone: "success",
      });
    }

    case "expedite": {
      if (!canRoleTransitionLaundryStatus(input.role as LaundryRole)) {
        return NextResponse.json(
          { error: `Role "${input.role}" cannot expedite laundry orders.` },
          { status: 403 }
        );
      }
      const prevStatus = order.status;
      order.status = "Quality Check / Ready";
      order.slaRemainingMins = 10;
      if (order.category === "VALET" && !order.billedToFolio) {
        const res = postValetChargeInternal(store, order);
        if (res.ok) {
          await mirrorValetChargeToDirectus(
            order,
            res.amount,
            `Laundry Valet ${order.id} (${order.roomOrDept})`
          );
        }
      }
      store.checkoutAlert = null;
      order.auditLogs.unshift({
        timestamp: getManilaTimestamp(),
        actor: actorLabel,
        action: "Early Checkout Expedite",
        prev: prevStatus,
        next: "Quality Check / Ready",
        reason: "Guest early checkout runner notification",
      });
      return respondWithSync({
        success: true,
        message: `Ticket ${order.id} expedited to Ready & posted to folio.`,
        tone: "success",
      });
    }

    case "reopen": {
      if (!canRolePerformSupervisorOverride(input.role as LaundryRole)) {
        return NextResponse.json(
          {
            error: `Role "${input.role}" cannot perform supervisor overrides.`,
          },
          { status: 403 }
        );
      }
      if (order.status !== "Delivered") {
        return NextResponse.json(
          { error: "Only Delivered tickets can be reopened." },
          { status: 400 }
        );
      }
      order.status = "Quality Check / Ready";
      order.auditLogs.unshift({
        timestamp: getManilaTimestamp(),
        actor: actorLabel,
        action: "Supervisor Reopen",
        prev: "Delivered",
        next: "Quality Check / Ready",
        reason: input.reason,
      });
      return respondWithSync({
        success: true,
        message: `Ticket ${order.id} reopened. Reason logged: ${input.reason}`,
        tone: "info",
      });
    }

    case "damage_credit": {
      if (!canRolePerformSupervisorOverride(input.role as LaundryRole)) {
        return NextResponse.json(
          {
            error: `Role "${input.role}" cannot issue damage or lost-garment credits.`,
          },
          { status: 403 }
        );
      }
      if (order.category !== "VALET") {
        return NextResponse.json(
          { error: "Damage credits apply only to Guest Valet tickets." },
          { status: 400 }
        );
      }
      const credit = Math.round(calculateLaundryOrderTotal(order) * 0.5);
      store.folios.unshift({
        id: `FOL-${store.nextFolioNum++}`,
        account: order.roomOrDept,
        source: `Damage Credit (${order.id} • Guest Relations)`,
        amount: -credit,
        status: "Credit Issued",
        timestamp: getManilaTimeLabel(),
      });
      order.auditLogs.unshift({
        timestamp: getManilaTimestamp(),
        actor: actorLabel,
        action: "Issued Damage / Lost Credit",
        prev: "Full Charge",
        next: `-₱${credit.toLocaleString()} Credit`,
        reason: input.reason,
      });
      return respondWithSync({
        success: true,
        message: `Issued ₱${credit.toLocaleString()} garment credit & logged to Guest Relations.`,
        tone: "success",
      });
    }
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const store = getLaundryStore();
  const liveMatch = await findDirectusLaundryOrderByCode(id);
  const idx = store.orders.findIndex((o) => o.id === id);
  const targetOrder = liveMatch?.order ?? (idx !== -1 ? store.orders[idx] : undefined);
  if (!targetOrder) {
    return NextResponse.json({ error: "Laundry ticket not found." }, { status: 404 });
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request role." }, { status: 400 });
  }

  if (!canRolePerformSupervisorOverride(parsed.data.role as LaundryRole)) {
    return NextResponse.json(
      { error: "Only Supervisors or System Admins can delete unbilled tickets." },
      { status: 403 }
    );
  }

  const check = canDeleteLaundryOrder(targetOrder);
  if (!check.allowed) {
    return NextResponse.json({ error: check.reason }, { status: 409 });
  }

  if (liveMatch) {
    const deleted = await deleteDirectusLaundryOrder(liveMatch.rowId);
    if (!deleted.ok) {
      return NextResponse.json({ error: deleted.error }, { status: 502 });
    }
  } else if (idx !== -1) {
    store.orders.splice(idx, 1);
  }
  return NextResponse.json({
    success: true,
    message: `Unbilled ticket ${id} removed from queue.`,
  });
}
