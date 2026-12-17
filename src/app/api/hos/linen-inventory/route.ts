import { NextResponse } from "next/server";
import { z } from "zod";
import {
  canAuditStock,
  getManilaDateString,
  getManilaTimestampString,
  recomputeInvStatus,
  RETENTION_DAYS,
} from "@/modules/hotel-operating-system/linen-inventory/lib/linen-engine";
import {
  API_BASE_URL,
  fetchDirectusInventory,
  fetchDirectusLiveTurnoverTasks,
  fetchDirectusLostFound,
  fetchLiveGuestsForMatch,
  findDirectusInventoryBySku,
  getAuthActor,
  getDirectusHeaders,
  getLinenStore,
  mapDirectusLostFoundRow,
  syncDirectusInventoryItem,
  toDirectusLostFoundPayload,
} from "@/modules/hotel-operating-system/linen-inventory/lib/linen-store";
import type { LinenRole, LostFoundItem } from "@/modules/hotel-operating-system/linen-inventory/types";
import { getRosterStoreRef } from "@/modules/hotel-operating-system/staff-roster/lib/roster-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roleEnum = z.enum([
  "Housekeeping Supervisor",
  "Housekeeper",
  "Front Desk / Security",
  "Manager / QA",
]);

const postActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("log_found_item"),
    role: roleEnum,
    description: z
      .string()
      .trim()
      .min(3, "Item description must be at least 3 characters.")
      .max(120, "Item description cannot exceed 120 characters.")
      .refine(
        (v) => /[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v),
        "Item description must contain meaningful words without repeated spam characters."
      ),
    foundDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine((v) => {
        const [y, m, d] = v.split("-").map(Number);
        const dt = new Date(Date.UTC(y, m - 1, d));
        return (
          dt.getUTCFullYear() === y &&
          dt.getUTCMonth() === m - 1 &&
          dt.getUTCDate() === d &&
          v <= getManilaDateString()
        );
      }, "Found date must be a valid calendar date not in the future."),
    locationType: z.enum(["Room", "Public Area"]),
    location: z
      .string()
      .trim()
      .min(2, "Location must be at least 2 characters.")
      .max(80, "Location cannot exceed 80 characters.")
      .refine(
        (v) =>
          /^[A-Za-z0-9][A-Za-z0-9\s.,'&()/#-]{1,79}$/.test(v) &&
          /[A-Za-z]{2,}/.test(v) &&
          !/(.)\1{5,}/.test(v),
        "Location must start with a letter or number and contain meaningful text (e.g. Room 304 or Main Lobby)."
      ),
    finderId: z
      .string()
      .trim()
      .min(2, "Finder Staff or Guest / Client name is required.")
      .max(80, "Finder field cannot exceed 80 characters.")
      .refine(
        (v) =>
          /^[A-Za-z]{2,6}-\d{2,6}$/.test(v) ||
          (/[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v)),
        "Select a Company Staff ID (e.g. EMP-104) or enter a valid Guest / Client name."
      ),
    storageBin: z
      .string()
      .trim()
      .min(3, "Storage Bin / Vault must be at least 3 characters.")
      .max(35, "Storage Bin / Vault cannot exceed 35 characters.")
      .refine(
        (v) => /[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v),
        "Storage Bin / Vault must contain meaningful text without repeated spam characters."
      ),
    highValue: z.boolean(),
    guestId: z.string().nullable().optional(),
    guestName: z.string().nullable().optional(),
    photoUrl: z.string().max(500).optional(),
  }),
  z.object({
    action: z.literal("stock_audit"),
    role: roleEnum,
    sku: z.string().trim().min(1).max(40),
    cleanStock: z.number().int().min(0).max(100000),
    soiledStock: z.number().int().min(0).max(100000),
    reason: z
      .string()
      .trim()
      .min(3, "Audit reason must be at least 3 characters.")
      .max(200)
      .refine(
        (v) => /[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v),
        "Audit reason must include meaningful words (not only numbers or symbols)."
      ),
  }),
  z.object({
    action: z.literal("trigger_reorder"),
    role: roleEnum,
    sku: z.string().trim().min(1).max(40),
  }),
  z.object({
    action: z.literal("receive_restock"),
    role: roleEnum,
    sku: z.string().trim().min(1).max(40),
  }),
  z.object({
    action: z.literal("complete_turnover"),
    role: roleEnum,
    taskId: z.string().trim().min(1).max(40),
  }),
  z.object({
    action: z.literal("reopen_turnover_qa"),
    role: roleEnum,
    taskId: z.string().trim().min(1).max(40),
  }),
  z.object({
    action: z.literal("process_laundry_return"),
    role: roleEnum,
  }),
]);

export async function GET() {
  const actor = await getAuthActor();
  if (!actor) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const store = getLinenStore();
  const today = getManilaDateString();
  const [liveLf, liveInv, guests, liveTurnovers] = await Promise.all([
    fetchDirectusLostFound(today, actor.token),
    fetchDirectusInventory(actor.token),
    fetchLiveGuestsForMatch(actor.token),
    fetchDirectusLiveTurnoverTasks(actor.token),
  ]);

  if (liveTurnovers) {
    const existingById = new Map(
      store.turnoverTasks.map((t) => [t.id, t] as const)
    );
    store.turnoverTasks = liveTurnovers.map((t) => {
      const prev = existingById.get(t.id);
      return prev?.deducted
        ? { ...t, status: "Completed", deducted: true }
        : t;
    });
  }

  const staffList = getRosterStoreRef()
    .staffList.filter((s) => s.active)
    .map(({ id, name, dept, roleTitle }) => ({ id, name, dept, roleTitle }));

  return NextResponse.json({
    success: true,
    data: {
      systemDate: today,
      retentionDays: RETENTION_DAYS,
      lostAndFound: liveLf.ok ? liveLf.items : store.lostAndFound,
      inventory: liveInv.ok ? liveInv.items : store.inventory,
      turnoverTasks: store.turnoverTasks,
      guests,
      staffList,
    },
  });
}

export async function POST(request: Request) {
  const actor = await getAuthActor();
  if (!actor) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  const parsed = postActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid input",
      },
      { status: 400 }
    );
  }

  const store = getLinenStore();
  const ts = getManilaTimestampString();
  const payload = parsed.data;

  if (payload.action === "log_found_item") {
    if (
      payload.highValue &&
      !payload.storageBin.toLowerCase().includes("vault")
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "High-value items must be assigned to a Secure Vault location.",
        },
        { status: 400 }
      );
    }

    const todayManila = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Manila",
    }).format(new Date());
    if (payload.foundDate < "2025-01-01" || payload.foundDate > todayManila) {
      return NextResponse.json(
        {
          success: false,
          error: `Found date must be between 2025-01-01 and ${todayManila}.`,
        },
        { status: 400 }
      );
    }

    const liveLf = await fetchDirectusLostFound(payload.foundDate, actor.token);
    const existingItems = liveLf.ok ? liveLf.items : store.lostAndFound;
    const nextNum = String(existingItems.length + 1).padStart(3, "0");
    const candidateId = `LNF-2026-${nextNum}`;
    const newId = existingItems.some((i) => i.id === candidateId)
      ? `LNF-2026-${Date.now().toString().slice(-4)}`
      : candidateId;
    const item: LostFoundItem = {
      id: newId,
      description: payload.description,
      foundDate: payload.foundDate,
      locationType: payload.locationType,
      location: payload.location,
      finderId: payload.finderId,
      storageBin: payload.storageBin,
      highValue: payload.highValue,
      vaultVerified: !payload.highValue,
      photoUrl:
        payload.photoUrl && payload.photoUrl.startsWith("https://")
          ? payload.photoUrl
          : `https://placehold.co/560x360/f1f5f9/334155?text=${encodeURIComponent(newId)}`,
      guestId: payload.locationType === "Room" ? payload.guestId ?? null : null,
      guestName:
        payload.locationType === "Room" ? payload.guestName ?? null : null,
      status: "Logged / Stored",
      claimant: null,
      auditLog: [
        {
          timestamp: ts,
          actor: payload.role,
          role: payload.role,
          action: "Logged Found Item",
          detail: `Stored in ${payload.storageBin}.`,
        },
      ],
    };

    if (liveLf.ok && API_BASE_URL) {
      const res = await fetch(`${API_BASE_URL}/items/lost_found_items_hos`, {
        method: "POST",
        headers: getDirectusHeaders(actor.token),
        body: JSON.stringify(toDirectusLostFoundPayload(item)),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return NextResponse.json(
          {
            success: false,
            error: `Directus save failed (${res.status}): ${errText || res.statusText}`,
          },
          { status: 502 }
        );
      }
      const createdJson = (await res.json().catch(() => null)) as {
        data?: Record<string, unknown>;
      } | null;
      const saved = createdJson?.data
        ? mapDirectusLostFoundRow(createdJson.data, payload.foundDate, 0)
        : item;
      return NextResponse.json({
        success: true,
        message: `Logged ${saved.id}.`,
        data: saved,
      });
    }

    store.lostAndFound.unshift(item);
    return NextResponse.json({
      success: true,
      message: `Logged ${newId}.`,
      data: item,
    });
  }

  if (payload.action === "stock_audit") {
    if (!canAuditStock(payload.role as LinenRole)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Stock Audit requires Housekeeping Supervisor or Manager / QA role.",
        },
        { status: 403 }
      );
    }
    const liveMatch = await findDirectusInventoryBySku(payload.sku, actor.token);
    const item = liveMatch?.item ?? store.inventory.find((i) => i.sku === payload.sku);
    if (!item) {
      return NextResponse.json(
        { success: false, error: "Inventory item not found" },
        { status: 404 }
      );
    }
    if (item.category !== "Linens" && payload.soiledStock > 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Consumables cannot have soiled stock.",
        },
        { status: 400 }
      );
    }
    const diff = payload.cleanStock - item.cleanStock;
    item.cleanStock = payload.cleanStock;
    item.soiledStock = item.category === "Linens" ? payload.soiledStock : 0;
    item.status = recomputeInvStatus(item);
    item.auditLog.push({
      timestamp: ts,
      actor: payload.role,
      change: `${diff >= 0 ? "+" : ""}${diff}`,
      note: payload.reason,
    });
    if (liveMatch) {
      const synced = await syncDirectusInventoryItem(
        liveMatch.rowId,
        item,
        actor.token
      );
      if (!synced.ok) {
        return NextResponse.json(
          { success: false, error: synced.error },
          { status: 502 }
        );
      }
    }
    return NextResponse.json({
      success: true,
      message: `Stock audit recorded for ${item.name}.`,
      data: item,
    });
  }

  if (payload.action === "trigger_reorder") {
    const liveMatch = await findDirectusInventoryBySku(payload.sku, actor.token);
    const item = liveMatch?.item ?? store.inventory.find((i) => i.sku === payload.sku);
    if (!item) {
      return NextResponse.json(
        { success: false, error: "Inventory item not found" },
        { status: 404 }
      );
    }
    if (item.status === "Reorder Requested") {
      return NextResponse.json(
        {
          success: false,
          error: `Reorder is already pending for ${item.name}.`,
        },
        { status: 409 }
      );
    }
    item.status = "Reorder Requested";
    item.auditLog.push({
      timestamp: ts,
      actor: payload.role,
      change: "PO Requested",
      note: "Submitted to Procurement Inventory",
    });
    if (liveMatch) {
      const synced = await syncDirectusInventoryItem(
        liveMatch.rowId,
        item,
        actor.token
      );
      if (!synced.ok) {
        return NextResponse.json(
          { success: false, error: synced.error },
          { status: 502 }
        );
      }
    }
    return NextResponse.json({
      success: true,
      message: `Reorder requested for ${item.name}.`,
      data: item,
    });
  }

  if (payload.action === "receive_restock") {
    const liveMatch = await findDirectusInventoryBySku(payload.sku, actor.token);
    const item = liveMatch?.item ?? store.inventory.find((i) => i.sku === payload.sku);
    if (!item) {
      return NextResponse.json(
        { success: false, error: "Inventory item not found" },
        { status: 404 }
      );
    }
    if (item.status !== "Reorder Requested") {
      return NextResponse.json(
        {
          success: false,
          error: `Cannot receive restock for ${item.name} unless a reorder has been requested.`,
        },
        { status: 409 }
      );
    }
    const addQty = Math.max(20, item.parLevel - item.cleanStock + 10);
    item.cleanStock += addQty;
    item.status = "Replenished";
    item.auditLog.push({
      timestamp: ts,
      actor: "Procurement Sync",
      change: `+${addQty}`,
      note: "Restock transfer received from Procurement Inventory",
    });
    if (liveMatch) {
      const synced = await syncDirectusInventoryItem(
        liveMatch.rowId,
        item,
        actor.token
      );
      if (!synced.ok) {
        return NextResponse.json(
          { success: false, error: synced.error },
          { status: 502 }
        );
      }
    }
    return NextResponse.json({
      success: true,
      message: `Received +${addQty} ${item.name} from Procurement.`,
      data: item,
    });
  }

  if (payload.action === "complete_turnover") {
    const task = store.turnoverTasks.find((t) => t.id === payload.taskId);
    if (!task) {
      return NextResponse.json(
        { success: false, error: "Turnover task not found" },
        { status: 404 }
      );
    }

    if (task.deducted) {
      task.status = "Completed";
      return NextResponse.json({
        success: true,
        idempotentGuard: true,
        message: `Idempotency Guard: ${task.room} (${task.id}) was already deducted. Double-deduction prevented.`,
      });
    }

    const liveInv = await fetchDirectusInventory(actor.token);
    const invItems = liveInv.ok ? liveInv.items : store.inventory;

    invItems.forEach((item) => {
      const qty = Math.min(item.cleanStock, item.turnoverQty);
      item.cleanStock -= qty;
      if (item.category === "Linens") {
        item.soiledStock += qty;
        item.auditLog.push({
          timestamp: ts,
          actor: `Dispatch Sync (${task.id})`,
          change: `-${qty} clean / +${qty} soiled`,
          note: `${task.room} turnover completed`,
        });
      } else {
        item.auditLog.push({
          timestamp: ts,
          actor: `Dispatch Sync (${task.id})`,
          change: `-${qty}`,
          note: `${task.room} turnover completed`,
        });
      }
      item.status = recomputeInvStatus(item);
    });

    if (liveInv.ok) {
      await Promise.all(
        invItems.map((item) => {
          const rowId = liveInv.rowIdsBySku.get(item.sku);
          return rowId !== undefined
            ? syncDirectusInventoryItem(rowId, item, actor.token)
            : Promise.resolve({ ok: true, status: 200 });
        })
      );
    }

    task.status = "Completed";
    task.deducted = true;
    return NextResponse.json({
      success: true,
      idempotentGuard: false,
      message: `${task.room} turnover completed: consumables deducted & linens shifted to soiled.`,
    });
  }

  if (payload.action === "reopen_turnover_qa") {
    const task = store.turnoverTasks.find((t) => t.id === payload.taskId);
    if (!task) {
      return NextResponse.json(
        { success: false, error: "Turnover task not found" },
        { status: 404 }
      );
    }
    task.status = "Reopened (QA)";
    return NextResponse.json({
      success: true,
      message: `${task.room} reopened for QA. Click "Complete Turnover" to verify no double-deduction occurs.`,
    });
  }

  // process_laundry_return
  const liveInv = await fetchDirectusInventory(actor.token);
  const invItems = liveInv.ok ? liveInv.items : store.inventory;
  let returned = 0;
  const updatedLinens = invItems.filter(
    (i) => i.category === "Linens" && i.soiledStock > 0
  );
  updatedLinens.forEach((linen) => {
    const qty = linen.soiledStock;
    linen.soiledStock = 0;
    linen.cleanStock += qty;
    returned += qty;
    linen.status = recomputeInvStatus(linen);
    linen.auditLog.push({
      timestamp: ts,
      actor: "Laundry Sync",
      change: `+${qty} clean / -${qty} soiled`,
      note: "Bulk batch returned from Laundry Dispatch",
    });
  });

  if (liveInv.ok && updatedLinens.length > 0) {
    await Promise.all(
      updatedLinens.map((linen) => {
        const rowId = liveInv.rowIdsBySku.get(linen.sku);
        return rowId !== undefined
          ? syncDirectusInventoryItem(rowId, linen, actor.token)
          : Promise.resolve({ ok: true, status: 200 });
      })
    );
  }

  return NextResponse.json({
    success: true,
    returnedCount: returned,
    message:
      returned > 0
        ? `Returned ${returned} clean linens from Laundry & Valet.`
        : "No soiled linens pending return.",
  });
}
