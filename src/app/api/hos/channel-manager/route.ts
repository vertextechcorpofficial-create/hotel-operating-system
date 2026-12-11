import { NextResponse } from "next/server";
import { z } from "zod";
import {
  canRoleManageChannels,
  canRoleResolveOverbooking,
  computeCommissionBreakdown,
  computeExponentialBackoffMs,
  computeSellableOtaInventory,
  findDuplicateExternalBooking,
  validateOtaIcalUrl,
  validateOtaPartnerName,
  validateOtaWebhookSecret,
} from "@/modules/hotel-operating-system/channel-manager/lib/channel-engine";
import {
  API_BASE_URL,
  appendAndPersistSyncLog,
  createDirectusChannel,
  fetchDirectusChannels,
  fetchDirectusLiveInventory,
  fetchDirectusSyncLogs,
  getAuthActor,
  getChannelStore,
  getManilaBusinessDate,
  getManilaTimeLabel,
  syncDirectusChannel,
  syncDirectusSyncLog,
} from "@/modules/hotel-operating-system/channel-manager/lib/channel-store";
import type {
  ChannelConnectionStatus,
  ChannelRole,
  IngestedOtaReservation,
} from "@/modules/hotel-operating-system/channel-manager/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roleSchema = z
  .enum(["Manager", "SysAdmin", "Supervisor", "Accounting"])
  .default("Manager");

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("cycle_channel"),
    role: roleSchema,
    channelId: z.string().min(1).max(40),
  }),
  z.object({
    action: z.literal("update_cap"),
    role: roleSchema,
    roomType: z.string().min(1).max(80),
    dateStr: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    cap: z.coerce.number().int().min(0).max(500),
  }),
  z.object({
    action: z.literal("toggle_stopsell"),
    role: roleSchema,
    roomType: z.string().min(1).max(80),
    dateStr: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }),
  z.object({
    action: z.literal("manual_sync"),
    role: roleSchema,
  }),
  z.object({
    action: z.literal("save_configs"),
    role: roleSchema,
    configs: z
      .array(
        z.object({
          id: z.string().min(1).max(40),
          apiKeyValid: z.boolean(),
          commissionPct: z.coerce.number().min(0).max(40),
          icalUrl: z.string().trim().min(5).max(300),
        })
      )
      .min(1)
      .max(20),
  }),
  z.object({
    action: z.literal("add_channel"),
    role: roleSchema,
    name: z.string().trim().min(2).max(80),
    commissionPct: z.coerce.number().min(0).max(40),
    icalUrl: z.string().trim().min(5).max(300),
    webhookSecret: z.string().trim().max(120).optional(),
    apiKeyValid: z.boolean().default(true),
  }),
  z.object({
    action: z.literal("ingest_webhook"),
    role: roleSchema,
    channelId: z.string().min(1).max(40),
    eventType: z.enum([
      "NEW_BOOKING",
      "DUPLICATE_TEST",
      "RACE_OVERBOOK",
      "CANCELLATION",
    ]),
    externalId: z.string().trim().min(2).max(80),
    dateStr: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    roomType: z.string().min(1).max(80),
    guestName: z.string().trim().min(2).max(120),
  }),
  z.object({
    action: z.literal("simulate_timeout"),
    role: roleSchema,
    channelId: z.string().optional(),
  }),
  z.object({
    action: z.literal("complete_backoff_retry"),
    role: roleSchema,
    logId: z.string().min(1).max(40),
  }),
  z.object({
    action: z.literal("retry_failed"),
    role: roleSchema,
  }),
  z.object({
    action: z.literal("resolve_overbooking"),
    role: roleSchema,
  }),
]);

export async function GET() {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const store = getChannelStore();
  const [liveChannels, liveLogs, liveInventory] = await Promise.all([
    fetchDirectusChannels(),
    fetchDirectusSyncLogs(),
    fetchDirectusLiveInventory(
      store.dates,
      store.roomInventory,
      store.ingestedReservations
    ),
  ]);
  if (liveInventory) {
    store.roomInventory = liveInventory;
  }

  return NextResponse.json({
    success: true,
    data: {
      channels: liveChannels.ok ? liveChannels.channels : store.channels,
      dates: store.dates,
      roomInventory: store.roomInventory,
      ingestedReservations: store.ingestedReservations,
      syncLogs: liveLogs.ok ? liveLogs.syncLogs : store.syncLogs,
      overbookingAlert: store.overbookingAlert,
      meta: {
        businessDate: getManilaBusinessDate(),
        directusChannelsMode: liveChannels.ok ? "live" : "fallback",
        directusLogsMode: liveLogs.ok ? "live" : "fallback",
      },
    },
  });
}

export async function POST(request: Request) {
  const auth = await getAuthActor();
  const webhookSecret = process.env.CHANNEL_WEBHOOK_SECRET;
  const providedSecret = request.headers.get("x-webhook-secret");
  const hasValidWebhookSecret = Boolean(
    webhookSecret && providedSecret && providedSecret === webhookSecret
  );

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  if (!auth.authenticated && !(input.action === "ingest_webhook" && hasValidWebhookSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const store = getChannelStore();
  const actorLabel = `${input.role} (${auth.actorName})`;
  const [liveChannels, liveLogs] = await Promise.all([
    fetchDirectusChannels(),
    fetchDirectusSyncLogs(),
  ]);
  const channelsList = liveChannels.ok ? liveChannels.channels : store.channels;
  const logsList = liveLogs.ok ? liveLogs.syncLogs : store.syncLogs;

  const logAction = (
    entry: Parameters<typeof appendAndPersistSyncLog>[1]
  ) =>
    appendAndPersistSyncLog(
      store,
      entry,
      liveLogs.ok,
      liveLogs.ok ? liveLogs.syncLogs.length : undefined
    );

  switch (input.action) {
    case "cycle_channel": {
      if (!canRoleManageChannels(input.role as ChannelRole)) {
        return NextResponse.json(
          {
            error:
              "Permission Denied: Only Revenue Managers or System Administrators can toggle OTA channel connections.",
          },
          { status: 403 }
        );
      }
      const ch = channelsList.find((c) => c.id === input.channelId);
      if (!ch) {
        return NextResponse.json(
          { error: "Channel not found." },
          { status: 404 }
        );
      }
      if (!ch.apiKeyValid && ch.status !== "Active") {
        return NextResponse.json(
          {
            error: `Cannot activate ${ch.name}: API credentials are invalid. Update credentials first.`,
          },
          { status: 400 }
        );
      }
      const order: ChannelConnectionStatus[] = [
        "Active",
        "Paused",
        "Disconnected",
      ];
      const nextStatus =
        order[(order.indexOf(ch.status) + 1) % order.length] || "Active";
      ch.status = nextStatus;

      if (liveChannels.ok) {
        const rowId = liveChannels.rowIdsByCode.get(ch.id);
        if (rowId !== undefined) await syncDirectusChannel(rowId, ch);
      }

      await logAction({
        channelName: ch.name,
        direction: "State Change",
        action: `Channel Connection transitioned to ${nextStatus}`,
        status: "Synced",
        actor: actorLabel,
        attempts: 1,
      });

      return NextResponse.json({
        success: true,
        message: `${ch.name} connection is now ${nextStatus}.`,
        tone: "info",
      });
    }

    case "update_cap": {
      if (!canRoleManageChannels(input.role as ChannelRole)) {
        return NextResponse.json(
          {
            error:
              "Permission Denied: Only Revenue Managers can modify channel allocation caps.",
          },
          { status: 403 }
        );
      }
      const room = store.roomInventory.find(
        (r) => r.roomType === input.roomType
      );
      if (!room || !room.dates[input.dateStr]) {
        return NextResponse.json(
          { error: "Room type or date cell not found." },
          { status: 404 }
        );
      }

      const maxSellable = Math.max(0, room.physicalRooms - room.outOfOrder);
      const capped = Math.min(maxSellable, Math.max(0, input.cap));
      room.dates[input.dateStr].cap = capped;

      await logAction({
        channelName: "All Active OTAs",
        direction: "Allocation Cap Update",
        action: `Set ${room.roomType} allocation cap to ${capped} on ${input.dateStr}`,
        status: "Synced",
        actor: actorLabel,
        attempts: 1,
      });

      return NextResponse.json({
        success: true,
        message: `Updated ${room.roomType} allocation cap to ${capped} on ${input.dateStr}.`,
        tone: "success",
      });
    }

    case "toggle_stopsell": {
      if (!canRoleManageChannels(input.role as ChannelRole)) {
        return NextResponse.json(
          {
            error:
              "Permission Denied: Only Revenue Managers can toggle Stop-Sell overrides.",
          },
          { status: 403 }
        );
      }
      const room = store.roomInventory.find(
        (r) => r.roomType === input.roomType
      );
      if (!room || !room.dates[input.dateStr]) {
        return NextResponse.json(
          { error: "Room type or date cell not found." },
          { status: 404 }
        );
      }

      const nextStopSell = !room.dates[input.dateStr].stopSell;
      room.dates[input.dateStr].stopSell = nextStopSell;

      await logAction({
        channelName: "All Active OTAs",
        direction: "Stop-Sell Override",
        action: `${nextStopSell ? "ENABLED" : "LIFTED"} Stop-Sell for ${room.roomType} on ${input.dateStr}`,
        status: "Synced",
        actor: actorLabel,
        attempts: 1,
      });

      return NextResponse.json({
        success: true,
        message: nextStopSell
          ? `Enabled Stop-Sell (0 sellable inventory pushed) for ${room.roomType} on ${input.dateStr}.`
          : `Lifted Stop-Sell restriction for ${room.roomType} on ${input.dateStr}.`,
        tone: nextStopSell ? "warning" : "success",
      });
    }

    case "manual_sync": {
      if (!canRoleManageChannels(input.role as ChannelRole)) {
        return NextResponse.json(
          {
            error:
              "Permission Denied: Only Revenue Managers or System Admins can force manual resyncs.",
          },
          { status: 403 }
        );
      }
      const activeChannels = channelsList.filter(
        (c) => c.status === "Active" && c.apiKeyValid
      );
      if (activeChannels.length === 0) {
        return NextResponse.json(
          {
            error:
              "Sync Blocked: No Active OTA channels with valid API credentials.",
          },
          { status: 400 }
        );
      }

      for (const ch of activeChannels) {
        ch.lastSync = "Just now";
        if (liveChannels.ok) {
          const rowId = liveChannels.rowIdsByCode.get(ch.id);
          if (rowId !== undefined) await syncDirectusChannel(rowId, ch);
        }
      }

      await logAction({
        channelName: activeChannels.map((c) => c.name).join(", "),
        direction: "Manual Sync Now",
        action:
          "Pushed full 5-day sellable inventory, stop-sell flags & parity rates",
        status: "Synced",
        actor: actorLabel,
        attempts: 1,
      });

      return NextResponse.json({
        success: true,
        message: `Synced live availability & rate parity across ${activeChannels.length} active OTA channels.`,
        tone: "success",
      });
    }

    case "save_configs": {
      if (!canRoleManageChannels(input.role as ChannelRole)) {
        return NextResponse.json(
          {
            error:
              "Permission Denied: Only System Administrators or Revenue Managers can configure OTA endpoints.",
          },
          { status: 403 }
        );
      }
      for (const cfg of input.configs) {
        const urlCheck = validateOtaIcalUrl(cfg.icalUrl);
        if (!urlCheck.ok) {
          const ch = channelsList.find((c) => c.id === cfg.id);
          if (ch) {
            ch.apiKeyValid = false;
            ch.status = "Disconnected";
          }
          return NextResponse.json(
            {
              error: `${ch?.name || cfg.id}: ${urlCheck.error}`,
            },
            { status: 400 }
          );
        }
      }
      for (const cfg of input.configs) {
        const ch = channelsList.find((c) => c.id === cfg.id);
        if (!ch) continue;
        ch.apiKeyValid = cfg.apiKeyValid;
        ch.commissionPct = cfg.commissionPct;
        ch.icalUrl = cfg.icalUrl;
        if (!cfg.apiKeyValid) {
          ch.status = "Disconnected";
        }
        if (liveChannels.ok) {
          const rowId = liveChannels.rowIdsByCode.get(ch.id);
          if (rowId !== undefined) await syncDirectusChannel(rowId, ch);
        }
      }

      await logAction({
        channelName: "Channel Configurations",
        direction: "Credentials & iCal",
        action:
          "Updated OTA API key validation states, commission %, and iCal feed endpoints",
        status: "Synced",
        actor: actorLabel,
        attempts: 1,
      });

      return NextResponse.json({
        success: true,
        message:
          "Updated OTA channel credentials, commission rates, and iCal endpoints.",
        tone: "success",
      });
    }

    case "add_channel": {
      if (!canRoleManageChannels(input.role as ChannelRole)) {
        return NextResponse.json(
          {
            error:
              "Permission Denied: Only System Administrators or Revenue Managers can add OTA partners.",
          },
          { status: 403 }
        );
      }
      const nameCheck = validateOtaPartnerName(input.name);
      if (!nameCheck.ok) {
        return NextResponse.json({ error: nameCheck.error }, { status: 400 });
      }
      const urlCheck = validateOtaIcalUrl(input.icalUrl);
      if (!urlCheck.ok) {
        return NextResponse.json({ error: urlCheck.error }, { status: 400 });
      }
      const secretCheck = validateOtaWebhookSecret(input.webhookSecret);
      if (!secretCheck.ok) {
        return NextResponse.json({ error: secretCheck.error }, { status: 400 });
      }
      const slug =
        input.name
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, "")
          .slice(0, 6) || "OTA";
      const channelId = `OTA-${slug}-${Date.now().toString().slice(-3)}`;
      const newChannel = {
        id: channelId,
        name: input.name,
        status: (input.apiKeyValid ? "Active" : "Disconnected") as ChannelConnectionStatus,
        commissionPct: input.commissionPct,
        apiKeyValid: input.apiKeyValid,
        webhookSecret:
          input.webhookSecret?.trim() ||
          `whsec_${slug.toLowerCase()}_${Date.now().toString().slice(-4)}`,
        icalUrl: input.icalUrl,
        lastSync: getManilaTimeLabel(),
      };

      if (liveChannels.ok && API_BASE_URL) {
        const created = await createDirectusChannel(newChannel);
        if (!created.ok) {
          return NextResponse.json(
            { error: created.error || "Failed to save new OTA channel." },
            { status: 502 }
          );
        }
      } else {
        store.channels.push(newChannel);
      }

      await logAction({
        channelName: newChannel.name,
        direction: "Configuration",
        action: `Onboarded OTA Partner (${newChannel.commissionPct}% commission)`,
        status: "Synced",
        actor: actorLabel,
        attempts: 1,
      });

      return NextResponse.json({
        success: true,
        message: `Added ${newChannel.name} (${newChannel.id}) to distribution channels.`,
      });
    }

    case "ingest_webhook": {
      const ch = channelsList.find((c) => c.id === input.channelId);
      if (!ch) {
        return NextResponse.json(
          { error: "Source OTA channel not found." },
          { status: 404 }
        );
      }
      if (!ch.apiKeyValid || ch.status === "Disconnected") {
        return NextResponse.json(
          {
            error: `Webhook Rejected: ${ch.name} channel is Disconnected or has invalid credentials.`,
          },
          { status: 400 }
        );
      }

      const roomRow = store.roomInventory.find(
        (r) => r.roomType === input.roomType
      );
      if (!roomRow || !roomRow.dates[input.dateStr]) {
        return NextResponse.json(
          { error: "Mapped room type or target date not found." },
          { status: 404 }
        );
      }

      const existing = findDuplicateExternalBooking(
        store.ingestedReservations,
        input.externalId
      );

      if (input.eventType === "CANCELLATION") {
        if (!existing) {
          return NextResponse.json(
            {
              error: `No existing reservation found for external ID ${input.externalId} to cancel.`,
            },
            { status: 404 }
          );
        }
        if (existing.status === "Cancelled") {
          return NextResponse.json({
            success: true,
            message: `Idempotent Notice: ${input.externalId} is already cancelled. No duplicate folio reversal created.`,
            tone: "info",
          });
        }
        existing.status = "Cancelled";
        const targetRoom = store.roomInventory.find(
          (r) => r.roomType === existing.roomType
        );
        if (targetRoom && targetRoom.dates[existing.date]) {
          targetRoom.dates[existing.date].confirmed = Math.max(
            0,
            targetRoom.dates[existing.date].confirmed - 1
          );
        }

        await logAction({
          channelName: ch.name,
          direction: "Inbound Cancellation",
          action: `Cancelled ${input.externalId} (${existing.resId}) and restored +1 inventory`,
          status: "Synced",
          actor: "Webhook Endpoint",
          attempts: 1,
        });

        return NextResponse.json({
          success: true,
          message: `OTA Cancellation processed cleanly for ${input.externalId}; inventory restored.`,
          tone: "warning",
        });
      }

      if (existing) {
        await logAction({
          channelName: ch.name,
          direction: "Idempotency Guard",
          action: `Ignored duplicate webhook payload for external ID ${input.externalId} (${existing.resId})`,
          status: "Synced",
          actor: "Webhook Endpoint",
          attempts: 1,
        });

        return NextResponse.json({
          success: true,
          duplicateBlocked: true,
          message: `Idempotent Webhook Guard: External ID ${input.externalId} already exists (${existing.resId}). Duplicate blocked!`,
          tone: "info",
        });
      }

      const calc = computeSellableOtaInventory(roomRow, input.dateStr);
      if (input.eventType === "RACE_OVERBOOK" || calc.sellableToOta <= 0) {
        store.overbookingAlert = {
          externalId: input.externalId,
          channelName: ch.name,
          guestName: input.guestName,
          roomType: input.roomType,
          dateStr: input.dateStr,
        };

        await logAction({
          channelName: ch.name,
          direction: "Overbooking Flag",
          action: `Flagged last-room race condition on ${input.externalId} (${input.roomType} • ${input.dateStr})`,
          status: "Failed",
          actor: "Webhook Endpoint",
          attempts: 1,
        });

        return NextResponse.json({
          success: true,
          overbookingFlagged: true,
          message: `ALERT: Last-room race condition flagged for ${input.externalId}!`,
          tone: "error",
        });
      }

      const breakdown = computeCommissionBreakdown(
        roomRow.parityRate,
        ch.commissionPct
      );
      const newRes: IngestedOtaReservation = {
        resId: `RES-${store.nextResNumber++}`,
        externalId: input.externalId,
        channelId: ch.id,
        channelName: ch.name,
        guestName: input.guestName,
        roomType: input.roomType,
        date: input.dateStr,
        grossAmount: breakdown.grossAmount,
        commissionPct: breakdown.commissionPct,
        commissionAmount: breakdown.commissionAmount,
        status: "Confirmed",
      };

      store.ingestedReservations.unshift(newRes);
      roomRow.dates[input.dateStr].confirmed += 1;

      await logAction({
        channelName: ch.name,
        direction: "Inbound Webhook",
        action: `Ingested ${input.externalId} → ${newRes.resId} (${input.roomType} • Comm ₱${breakdown.commissionAmount.toLocaleString()})`,
        status: "Synced",
        actor: "Webhook Endpoint",
        attempts: 1,
      });

      const prefix = ch.id.split("-")[1] || "OTA";
      const nextSuggestedRef = `${prefix}-${Math.floor(100000 + Math.random() * 899999)}`;

      return NextResponse.json({
        success: true,
        nextSuggestedRef,
        message: `Ingested ${input.externalId} into reservations_hos (${newRes.resId}) and pushed updated availability!`,
        tone: "success",
      });
    }

    case "simulate_timeout": {
      const ch =
        channelsList.find((c) => c.id === input.channelId) ||
        channelsList[1] ||
        channelsList[0];
      const backoffMs = computeExponentialBackoffMs(2);
      const log = await logAction({
        channelName: ch.name,
        direction: "Inbound Webhook",
        action:
          "HTTP 504 Timeout on webhook payload — Exponential Backoff Retry #1",
        status: "Retrying",
        actor: "Retry Worker",
        attempts: 1,
      });

      return NextResponse.json({
        success: true,
        data: { logId: log.logId, backoffMs },
        message:
          "Webhook timeout detected! Retrying automatically with exponential backoff...",
        tone: "warning",
      });
    }

    case "complete_backoff_retry": {
      const targetLog = logsList.find((l) => l.logId === input.logId);
      if (!targetLog) {
        return NextResponse.json(
          { error: "Sync log job not found." },
          { status: 404 }
        );
      }
      if (targetLog.status !== "Retrying") {
        return NextResponse.json(
          {
            error: `Sync job ${targetLog.logId} is "${targetLog.status}", not Retrying.`,
          },
          { status: 409 }
        );
      }
      targetLog.status = "Synced";
      targetLog.attempts = Math.max(2, targetLog.attempts + 1);
      targetLog.action =
        "Recovered via Exponential Backoff Retry #2 — Payload committed cleanly";
      if (liveLogs.ok) {
        const rowId = liveLogs.rowIdsByCode.get(targetLog.logId);
        if (rowId !== undefined) await syncDirectusSyncLog(rowId, targetLog);
      }

      return NextResponse.json({
        success: true,
        message: `Backoff recovery succeeded for ${targetLog.logId}!`,
        tone: "success",
      });
    }

    case "retry_failed": {
      let retried = 0;
      for (const log of logsList) {
        if (log.status === "Failed") {
          log.status = "Synced";
          log.attempts += 1;
          log.action += " (Manually Retried & Synced)";
          if (liveLogs.ok) {
            const rowId = liveLogs.rowIdsByCode.get(log.logId);
            if (rowId !== undefined) await syncDirectusSyncLog(rowId, log);
          }
          retried += 1;
        }
      }

      return NextResponse.json({
        success: true,
        retried,
        message:
          retried > 0
            ? `Retried and synced ${retried} failed job(s).`
            : "No failed sync jobs in queue.",
        tone: retried > 0 ? "success" : "info",
      });
    }

    case "resolve_overbooking": {
      if (!canRoleResolveOverbooking(input.role as ChannelRole)) {
        return NextResponse.json(
          {
            error:
              "Permission Denied: Only Front Desk Supervisors, Revenue Managers, or SysAdmins can resolve overbookings.",
          },
          { status: 403 }
        );
      }
      if (!store.overbookingAlert) {
        return NextResponse.json({
          success: true,
          message: "No active overbooking alert to resolve.",
          tone: "info",
        });
      }

      const alert = store.overbookingAlert;
      store.overbookingAlert = null;
      await logAction({
        channelName: alert.channelName,
        direction: "Overbooking Resolved",
        action: `Front Desk upgraded/rebalanced ${alert.externalId} (${alert.guestName})`,
        status: "Synced",
        actor: actorLabel,
        attempts: 1,
      });

      return NextResponse.json({
        success: true,
        message:
          "Overbooking alert resolved and inventory rebalanced across channels.",
        tone: "success",
      });
    }
  }
}
