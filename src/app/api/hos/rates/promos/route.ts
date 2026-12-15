import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { canRoleEditPromos } from "@/modules/hotel-operating-system/rate-revenue-management/lib/rate-engine";
import {
  API_BASE_URL,
  fetchMergedPromoCodes,
  getDirectusHeaders,
  getManilaTimestampLabel,
  getPricingAuthActor,
  getRateStore,
} from "@/modules/hotel-operating-system/rate-revenue-management/lib/rate-store";
import { syncRateRecordToDirectus } from "@/modules/hotel-operating-system/rate-revenue-management/lib/rate-unified-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createPromoSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, "Promo code must be at least 3 characters.")
    .max(32)
    .transform((v) => v.toUpperCase()),
  discountType: z.enum(["pct", "fixed"]),
  discountValue: z.coerce.number().positive("Discount value must be positive."),
  minNights: z.coerce.number().int().min(1).max(30).default(1),
  maxRedemptions: z.coerce.number().int().min(1).max(10000).default(50),
  validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const togglePromoSchema = z.object({
  promoId: z.coerce.number().int().positive(),
});

export async function GET() {
  const auth = await getPricingAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const promos = await fetchMergedPromoCodes();
  return NextResponse.json({ success: true, data: promos });
}

export async function POST(request: NextRequest) {
  const auth = await getPricingAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canRoleEditPromos(auth.role)) {
    return NextResponse.json(
      { error: "Sales/Marketing or Revenue Manager role required." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = createPromoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid promo code." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.validUntil < d.validFrom) {
      return NextResponse.json(
        { error: "Valid Until date must be on or after Valid From date." },
        { status: 400 }
      );
    }
    if (d.discountType === "pct" && d.discountValue > 90) {
      return NextResponse.json(
        { error: "Percentage discount cannot exceed 90%." },
        { status: 400 }
      );
    }

    const existing = await fetchMergedPromoCodes();
    if (existing.some((p) => p.code === d.code)) {
      return NextResponse.json(
        { error: `Promo code "${d.code}" already exists.` },
        { status: 409 }
      );
    }

    const store = getRateStore();
    const newPromo = {
      id: Date.now(),
      code: d.code,
      discountType: d.discountType,
      discountValue: d.discountValue,
      validFrom: d.validFrom,
      validUntil: d.validUntil,
      minNights: d.minNights,
      maxRedemptions: d.maxRedemptions,
      usedCount: 0,
      active: true,
    };

    if (API_BASE_URL) {
      await fetch(`${API_BASE_URL.replace(/\/$/, "")}/items/promo_codes_hos`, {
        method: "POST",
        headers: getDirectusHeaders(),
        body: JSON.stringify({
          code: newPromo.code,
          discount_type: newPromo.discountType,
          discount_value: newPromo.discountValue,
          valid_from: newPromo.validFrom,
          valid_until: newPromo.validUntil,
          min_nights: newPromo.minNights,
          max_redemptions: newPromo.maxRedemptions,
          used_count: 0,
          active: true,
        }),
      }).catch(() => null);
    }

    store.fallbackPromos.unshift(newPromo);
    void syncRateRecordToDirectus({
      recordType: "promo_code",
      codeOrKey: newPromo.code,
      name: newPromo.code,
      amountOrPct: newPromo.discountValue,
      minValue: newPromo.minNights,
      maxValue: newPromo.maxRedemptions,
      usedCount: 0,
      active: true,
      payload: {
        discountType: newPromo.discountType,
        validFrom: newPromo.validFrom,
        validUntil: newPromo.validUntil,
      },
    });
    store.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      time: getManilaTimestampLabel(),
      actor: auth.actorName,
      action: "Promo Code Launched",
      detail: `Created ${newPromo.code} (${
        newPromo.discountType === "pct"
          ? `${newPromo.discountValue}%`
          : `₱${newPromo.discountValue.toLocaleString()}`
      } off, cap ${newPromo.maxRedemptions}).`,
    });

    return NextResponse.json({ success: true, data: newPromo }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create promo." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await getPricingAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canRoleEditPromos(auth.role)) {
    return NextResponse.json(
      { error: "Sales/Marketing or Revenue Manager role required." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = togglePromoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid promo ID." },
        { status: 400 }
      );
    }

    const store = getRateStore();
    const fb = store.fallbackPromos.find((p) => p.id === parsed.data.promoId);
    if (fb) {
      fb.active = !fb.active;
      void syncRateRecordToDirectus({
        recordType: "promo_code",
        codeOrKey: fb.code,
        name: fb.code,
        amountOrPct: fb.discountValue,
        minValue: fb.minNights,
        maxValue: fb.maxRedemptions,
        usedCount: fb.usedCount,
        active: fb.active,
        payload: {
          discountType: fb.discountType,
          validFrom: fb.validFrom,
          validUntil: fb.validUntil,
        },
      });
      return NextResponse.json({ success: true, data: fb });
    }

    const all = await fetchMergedPromoCodes();
    const target = all.find((p) => p.id === parsed.data.promoId);
    if (!target) {
      return NextResponse.json(
        { error: "Promo code not found." },
        { status: 404 }
      );
    }
    const nextActive = !target.active;
    store.promoUsageOverlay[target.id] = {
      ...store.promoUsageOverlay[target.id],
      active: nextActive,
    };
    return NextResponse.json({
      success: true,
      data: { ...target, active: nextActive },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to toggle promo." },
      { status: 500 }
    );
  }
}
