import { NextResponse } from "next/server";
import { z } from "zod";
import {
  canClaimItem,
  canDispose,
  canVerifyVault,
  getManilaDateString,
  getManilaTimestampString,
  getRetention,
  isManagerQA,
} from "@/modules/hotel-operating-system/linen-inventory/lib/linen-engine";
import {
  findDirectusLostFoundByCode,
  getAuthActor,
  getLinenStore,
  syncDirectusLostFoundItem,
} from "@/modules/hotel-operating-system/linen-inventory/lib/linen-store";
import type { LinenRole } from "@/modules/hotel-operating-system/linen-inventory/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roleEnum = z.enum([
  "Housekeeping Supervisor",
  "Housekeeper",
  "Front Desk / Security",
  "Manager / QA",
]);

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("verify_vault"),
    role: roleEnum,
  }),
  z.object({
    action: z.literal("notify_guest"),
    role: roleEnum,
  }),
  z.object({
    action: z.literal("claim"),
    role: roleEnum,
    claimantName: z
      .string()
      .trim()
      .min(2, "Claimant Full Name must be at least 2 characters.")
      .max(120)
      .refine(
        (v) => /[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v),
        "Claimant Full Name must contain valid alphabetic characters."
      ),
    claimantGovId: z
      .string()
      .trim()
      .min(6, "Government ID / Passport Number must be at least 6 characters.")
      .max(80)
      .refine(
        (v) =>
          v.replace(/[^A-Za-z0-9]/g, "").length >= 6 &&
          !/(.)\1{5,}/.test(v),
        "Government ID / Passport Number must contain at least 6 alphanumeric characters."
      ),
    notes: z.string().trim().max(240).optional(),
  }),
  z.object({
    action: z.literal("ship"),
    role: roleEnum,
  }),
  z.object({
    action: z.literal("dispose"),
    role: roleEnum,
    managerOverride: z.boolean().optional(),
  }),
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthActor();
  if (!actor) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const store = getLinenStore();
  const liveMatch = await findDirectusLostFoundByCode(
    id,
    getManilaDateString(),
    actor.token
  );
  const item = liveMatch?.item ?? store.lostAndFound.find((i) => i.id === id);
  if (!item) {
    return NextResponse.json(
      { success: false, error: "Lost & Found item not found" },
      { status: 404 }
    );
  }

  async function respondWithSync(resBody: Record<string, unknown>) {
    if (liveMatch && item && actor) {
      const synced = await syncDirectusLostFoundItem(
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
    return NextResponse.json(resBody);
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

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid input",
      },
      { status: 400 }
    );
  }

  const ts = getManilaTimestampString();
  const payload = parsed.data;
  const role = payload.role as LinenRole;

  if (
    item.status === "Claimed" ||
    item.status === "Shipped" ||
    item.status === "Disposed"
  ) {
    return NextResponse.json(
      {
        success: false,
        error: `Item ${id} is already in closed state "${item.status}" and cannot be modified.`,
      },
      { status: 409 }
    );
  }

  if (payload.action === "verify_vault") {
    if (!item.highValue) {
      return NextResponse.json(
        {
          success: false,
          error: "Vault verification is only required for high-value items.",
        },
        { status: 400 }
      );
    }
    if (item.vaultVerified) {
      return NextResponse.json(
        {
          success: false,
          error: `Item ${id} is already vault verified.`,
        },
        { status: 409 }
      );
    }
    if (!canVerifyVault(role)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Only Housekeeping Supervisor or Manager / QA can verify vault items.",
        },
        { status: 403 }
      );
    }
    item.vaultVerified = true;
    item.auditLog.push({
      timestamp: ts,
      actor: role,
      role,
      action: "Vault Verified",
      detail: `Supervisor verified high-value custody in ${item.storageBin}.`,
    });
    return respondWithSync({
      success: true,
      message: `Vault verification completed for ${id}.`,
      data: item,
    });
  }

  if (payload.action === "notify_guest") {
    item.status = "Guest Notified";
    item.auditLog.push({
      timestamp: ts,
      actor: role,
      role,
      action: "Guest Notified",
      detail: `Contacted ${item.guestName || "guest"} on file.`,
    });
    return respondWithSync({
      success: true,
      message: `${id} marked as Guest Notified.`,
      data: item,
    });
  }

  if (payload.action === "claim") {
    if (!canClaimItem(role)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Only Front Desk / Security, Supervisor, or Manager can process claims.",
        },
        { status: 403 }
      );
    }
    if (item.highValue && !item.vaultVerified) {
      return NextResponse.json(
        {
          success: false,
          error: "High-value items require Supervisor Vault verification first.",
        },
        { status: 400 }
      );
    }
    item.status = "Claimed";
    item.claimant = {
      name: payload.claimantName,
      govId: payload.claimantGovId,
      officer: role,
      timestamp: ts,
    };
    item.auditLog.push({
      timestamp: ts,
      actor: role,
      role,
      action: "Marked Claimed",
      detail: `Released to ${payload.claimantName} (ID: ${payload.claimantGovId}). ${
        payload.notes || ""
      }`.trim(),
    });
    return respondWithSync({
      success: true,
      message: `${id} marked Claimed. Claim Receipt ready.`,
      data: item,
    });
  }

  if (payload.action === "ship") {
    if (!canClaimItem(role)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Only Front Desk / Security, Supervisor, or Manager can mark shipped.",
        },
        { status: 403 }
      );
    }
    if (item.highValue && !item.vaultVerified) {
      return NextResponse.json(
        {
          success: false,
          error: "High-value items require Supervisor Vault verification first.",
        },
        { status: 400 }
      );
    }
    item.status = "Shipped";
    item.auditLog.push({
      timestamp: ts,
      actor: role,
      role,
      action: "Marked Shipped",
      detail: "Dispatched via guest-arranged courier.",
    });
    return respondWithSync({
      success: true,
      message: `${id} marked as Shipped.`,
      data: item,
    });
  }

  // dispose
  const ret = getRetention(item.foundDate, getManilaDateString());
  const overrideAllowed = isManagerQA(role) && Boolean(payload.managerOverride);
  if (!((ret.isOverdue && canDispose(role)) || overrideAllowed)) {
    return NextResponse.json(
      {
        success: false,
        error: "Disposal blocked before 90-day retention period.",
      },
      { status: 403 }
    );
  }

  item.status = "Disposed";
  item.auditLog.push({
    timestamp: ts,
    actor: role,
    role,
    action: "Disposed / Donated",
    detail: ret.isOverdue
      ? "Past 90-day retention; approved for disposal/donation."
      : "Manager / QA early retention override logged.",
  });
  return respondWithSync({
    success: true,
    message: `${id} marked as Disposed / Donated.`,
    data: item,
  });
}
