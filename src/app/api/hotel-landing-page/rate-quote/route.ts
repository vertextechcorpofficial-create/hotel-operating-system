import { NextResponse } from "next/server";
import { z } from "zod";
import {
  addDaysISO,
  computeNightlyRate,
  parseDateUTC,
  validatePromo,
} from "@/modules/hotel-operating-system/rate-management/lib/rate-engine";
import { getRateWorkspace } from "@/modules/hotel-operating-system/rate-management/lib/rate-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const quoteSchema = z.object({
  rooms: z
    .array(
      z.object({
        id: z.coerce.number().int().positive(),
        name: z.string().min(1).max(120),
        price: z.coerce.number().nonnegative(),
      })
    )
    .min(1)
    .max(20),
  checkin: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkout: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  promoCode: z.string().max(40).optional().default(""),
});

export async function POST(req: Request) {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = quoteSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid quote payload" },
      { status: 400 }
    );
  }

  const { rooms, checkin, checkout, promoCode } = parsed.data;
  if (checkout <= checkin) {
    return NextResponse.json(
      { error: "Check-out date must be after check-in date." },
      { status: 400 }
    );
  }

  const nights = Math.max(
    1,
    Math.min(
      60,
      Math.round(
        (parseDateUTC(checkout).getTime() - parseDateUTC(checkin).getTime()) /
          86400000
      )
    )
  );

  const ws = await getRateWorkspace();

  let dynamicSubtotal = 0;
  let baseSubtotal = 0;
  const matchedCodes: string[] = [];
  const appliedRulesSet = new Set<string>();

  for (const room of rooms) {
    const normalized = room.name.trim().toLowerCase();
    const matchedType =
      ws.roomTypes.find((rt) => rt.name.toLowerCase() === normalized) ||
      ws.roomTypes.find(
        (rt) =>
          normalized.includes(rt.name.toLowerCase()) ||
          rt.name.toLowerCase().includes(normalized)
      );

    if (matchedType) {
      matchedCodes.push(matchedType.code);
      let cur = checkin;
      for (let i = 0; i < nights; i++) {
        const calc = computeNightlyRate(
          matchedType.code,
          cur,
          ws.roomTypes,
          ws.rateRules
        );
        dynamicSubtotal += calc.finalRate;
        baseSubtotal += calc.basePrice;
        if (calc.winningRule) appliedRulesSet.add(calc.winningRule.name);
        cur = addDaysISO(cur, 1);
      }
    } else {
      const staticStay = room.price * nights;
      dynamicSubtotal += staticStay;
      baseSubtotal += staticStay;
    }
  }

  const primaryCode = matchedCodes[0] || ws.roomTypes[0]?.code || "DLX-K";
  const cleanedPromo = promoCode.trim().toUpperCase();
  const promoResult = cleanedPromo
    ? validatePromo(
        cleanedPromo,
        primaryCode,
        nights,
        dynamicSubtotal,
        checkin,
        ws.promoCodes
      )
    : null;

  let discount = promoResult?.valid ? promoResult.discount : 0;
  let finalTotal = dynamicSubtotal - discount;
  if (finalTotal < 0) {
    discount = dynamicSubtotal;
    finalTotal = 0;
  }

  return NextResponse.json({
    nights,
    baseSubtotal,
    dynamicSubtotal,
    discount,
    finalTotal,
    appliedRules: Array.from(appliedRulesSet),
    promo: promoResult
      ? {
          code: cleanedPromo,
          valid: promoResult.valid,
          message: promoResult.msg,
        }
      : null,
  });
}
