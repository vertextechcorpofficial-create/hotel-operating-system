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
  fetchLiveGuestsForMatch,
  getAuthActor,
  getLinenStore,
} from "@/modules/hotel-operating-system/linen-inventory/lib/linen-store";
import type { LinenRole, LostFoundItem } from "@/modules/hotel-operating-system/linen-inventory/types";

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
    description: z.string().trim().min(2).max(200),
    foundDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    locationType: z.enum(["Room", "Public Area"]),
    location: z.string().trim().min(1).max(120),
    finderId: z.string().trim().min(1).max(40),
    storageBin: z.string().trim().min(1).max(100),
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
    reason: z.string().trim().min(2).max(200),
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
  const guests = await fetchLiveGuestsForMatch(actor.token);

  return NextResponse.json({
    success: true,
    data: {
      systemDate: getManilaDateString(),
      retentionDays: RETENTION_DAYS,
      lostAndFound: store.lostAndFound,
      inventory: store.inventory,
      turnoverTasks: store.turnoverTasks,
      guests,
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

    const nextNum = String(store.lostAndFound.length + 1).padStart(3, "0");
    const newId = `LNF-2026-${nextNum}`;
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
    const item = store.inventory.find((i) => i.sku === payload.sku);
    if (!item) {
      return NextResponse.json(
        { success: false, error: "Inventory item not found" },
        { status: 404 }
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
    return NextResponse.json({
      success: true,
      message: `Stock audit recorded for ${item.name}.`,
      data: item,
    });
  }

  if (payload.action === "trigger_reorder") {
    const item = store.inventory.find((i) => i.sku === payload.sku);
    if (!item) {
      return NextResponse.json(
        { success: false, error: "Inventory item not found" },
        { status: 404 }
      );
    }
    item.status = "Reorder Requested";
    item.auditLog.push({
      timestamp: ts,
      actor: payload.role,
      change: "PO Requested",
      note: "Submitted to /hos/procurement-inventory",
    });
    return NextResponse.json({
      success: true,
      message: `Reorder requested for ${item.name}.`,
      data: item,
    });
  }

  if (payload.action === "receive_restock") {
    const item = store.inventory.find((i) => i.sku === payload.sku);
    if (!item) {
      return NextResponse.json(
        { success: false, error: "Inventory item not found" },
        { status: 404 }
      );
    }
    const addQty = Math.max(20, item.parLevel - item.cleanStock + 10);
    item.cleanStock += addQty;
    item.status = "Replenished";
    item.auditLog.push({
      timestamp: ts,
      actor: "Procurement Sync",
      change: `+${addQty}`,
      note: "Restock transfer received from /hos/procurement-inventory",
    });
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

    store.inventory.forEach((item) => {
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
  let returned = 0;
  store.inventory
    .filter((i) => i.category === "Linens" && i.soiledStock > 0)
    .forEach((linen) => {
      const qty = linen.soiledStock;
      linen.soiledStock = 0;
      linen.cleanStock += qty;
      returned += qty;
      linen.status = recomputeInvStatus(linen);
      linen.auditLog.push({
        timestamp: ts,
        actor: "Laundry Sync",
        change: `+${qty} clean / -${qty} soiled`,
        note: "Bulk batch returned from /hos/laundry-dispatch",
      });
    });

  return NextResponse.json({
    success: true,
    returnedCount: returned,
    message:
      returned > 0
        ? `Returned ${returned} clean linens from Laundry & Valet.`
        : "No soiled linens pending return.",
  });
}
