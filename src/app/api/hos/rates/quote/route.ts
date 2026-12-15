import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { calculateStayQuote } from "@/modules/hotel-operating-system/rate-revenue-management/lib/rate-engine";
import {
  fetchMergedPromoCodes,
  fetchMergedRoomTypes,
  getManilaTimestampLabel,
  getPricingAuthActor,
  getRateStore,
} from "@/modules/hotel-operating-system/rate-revenue-management/lib/rate-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const quoteRequestSchema = z.object({
  roomTypeId: z.coerce.number().int().positive(),
  ratePlanId: z.coerce.number().int().positive(),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  promoCode: z.string().trim().max(40).optional().default(""),
  confirmSnapshot: z.boolean().optional().default(false),
});

export async function POST(request: NextRequest) {
  const auth = await getPricingAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = quoteRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid quote request." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const store = getRateStore();
    const [roomTypes, promoCodes] = await Promise.all([
      fetchMergedRoomTypes(),
      fetchMergedPromoCodes(),
    ]);

    const roomType = roomTypes.find((r) => r.id === d.roomTypeId);
    if (!roomType) {
      return NextResponse.json(
        { error: "Room type not found." },
        { status: 404 }
      );
    }
    const plan =
      store.ratePlans.find((p) => p.id === d.ratePlanId && p.active) ??
      store.ratePlans[0];

    const quote = calculateStayQuote({
      roomType,
      plan,
      checkIn: d.checkIn,
      checkOut: d.checkOut,
      promoCodeStr: d.promoCode,
      dailyOccupancy: store.dailyOccupancy,
      calendarOverrides: store.calendarOverrides,
      yieldRules: store.yieldRules,
      promoCodes,
    });

    if (d.confirmSnapshot && quote.valid) {
      if (quote.promoApplied) {
        const promo = quote.promoApplied;
        const fbPromo = store.fallbackPromos.find((p) => p.id === promo.id);
        if (fbPromo && fbPromo.usedCount < fbPromo.maxRedemptions) {
          fbPromo.usedCount += 1;
        } else {
          store.promoUsageOverlay[promo.id] = {
            ...store.promoUsageOverlay[promo.id],
            usedCount: Math.min(promo.maxRedemptions, promo.usedCount + 1),
          };
        }
      }
      store.auditLogs.unshift({
        id: `aud-${Date.now()}`,
        time: getManilaTimestampLabel(),
        actor: auth.actorName,
        action: "Stay Quote Snapshotted",
        detail: `Locked ₱${quote.netTotal.toLocaleString()} (${quote.nightsCount} night(s), ${roomType.name}, ${plan.code})${
          quote.promoApplied ? ` with promo ${quote.promoApplied.code}` : ""
        }.`,
      });
    }

    return NextResponse.json({ success: true, data: quote });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to compute quote." },
      { status: 500 }
    );
  }
}
