import type {
  CalendarOverride,
  PromoCode,
  RatePlan,
  YieldRule,
} from "../types";
import { API_BASE_URL, getDirectusHeaders } from "./rate-store";

export async function syncRateRecordToDirectus(params: {
  recordType:
    | "rate_plan"
    | "calendar_override"
    | "yield_rule"
    | "promo_code"
    | "guardrail";
  codeOrKey: string;
  name: string;
  roomTypeId?: number | null;
  ratePlanId?: number | null;
  targetDate?: string | null;
  amountOrPct?: number | null;
  minValue?: number | null;
  maxValue?: number | null;
  usedCount?: number;
  active?: boolean;
  payload?: Record<string, unknown>;
}): Promise<boolean> {
  if (!API_BASE_URL) return false;
  const base = API_BASE_URL.replace(/\/$/, "");
  const headers = getDirectusHeaders();

  const body = {
    record_type: params.recordType,
    code_or_key: params.codeOrKey,
    name: params.name,
    room_type_id: params.roomTypeId ?? null,
    rate_plan_id: params.ratePlanId ?? null,
    target_date: params.targetDate ?? null,
    amount_or_pct: params.amountOrPct ?? null,
    min_value: params.minValue ?? null,
    max_value: params.maxValue ?? null,
    used_count: params.usedCount ?? 0,
    active: params.active === false ? 0 : 1,
    payload: params.payload ?? {},
  };

  try {
    const existingRes = await fetch(
      `${base}/items/rate_management_hos?filter[code_or_key][_eq]=${encodeURIComponent(
        params.codeOrKey
      )}&limit=1&fields=id`,
      { headers, cache: "no-store" }
    );
    if (existingRes.ok) {
      const existingJson = (await existingRes.json()) as {
        data?: Array<{ id: number }>;
      };
      const existingId = existingJson.data?.[0]?.id;
      if (existingId) {
        const patchRes = await fetch(
          `${base}/items/rate_management_hos/${existingId}`,
          {
            method: "PATCH",
            headers,
            body: JSON.stringify(body),
          }
        );
        return patchRes.ok;
      }
    }

    const postRes = await fetch(`${base}/items/rate_management_hos`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    return postRes.ok;
  } catch {
    return false;
  }
}

export async function fetchUnifiedRateRecords(): Promise<{
  ok: boolean;
  ratePlans: RatePlan[];
  yieldRules: YieldRule[];
  promoCodes: PromoCode[];
  calendarOverrides: Record<string, CalendarOverride>;
  guardrails: Record<
    number,
    { basePrice?: number; minFloor: number; maxCeiling: number }
  >;
}> {
  const empty = {
    ok: false,
    ratePlans: [],
    yieldRules: [],
    promoCodes: [],
    calendarOverrides: {},
    guardrails: {},
  };
  if (!API_BASE_URL) return empty;

  try {
    const res = await fetch(
      `${API_BASE_URL.replace(/\/$/, "")}/items/rate_management_hos?limit=500&sort=-id`,
      { headers: getDirectusHeaders(), cache: "no-store" }
    );
    if (!res.ok) return empty;
    const json = (await res.json()) as {
      data?: Array<Record<string, unknown>>;
    };
    const rows = json.data ?? [];
    if (rows.length === 0) return empty;

    const ratePlans: RatePlan[] = [];
    const yieldRules: YieldRule[] = [];
    const promoCodes: PromoCode[] = [];
    const calendarOverrides: Record<string, CalendarOverride> = {};
    const guardrails: Record<
      number,
      { basePrice?: number; minFloor: number; maxCeiling: number }
    > = {};

    for (const r of rows) {
      const type = String(r.record_type ?? "");
      const payload =
        typeof r.payload === "string"
          ? (JSON.parse(r.payload) as Record<string, unknown>)
          : ((r.payload ?? {}) as Record<string, unknown>);

      if (type === "rate_plan") {
        ratePlans.push({
          id: Number(r.id),
          code: String(r.code_or_key),
          name: String(r.name),
          pricingMode: String(
            payload.pricingMode ?? "derived_pct"
          ) as RatePlan["pricingMode"],
          adjustmentValue: Number(r.amount_or_pct ?? 0),
          isRefundable: payload.isRefundable !== false,
          visibility: String(
            payload.visibility ?? "public"
          ) as RatePlan["visibility"],
          active: Boolean(r.active),
        });
      } else if (type === "yield_rule") {
        yieldRules.push({
          id: Number(r.id),
          name: String(r.name),
          roomTypeId: r.room_type_id ? Number(r.room_type_id) : null,
          minOcc: Number(r.min_value ?? 0),
          maxOcc: Number(r.max_value ?? 100),
          adjustmentPct: Number(r.amount_or_pct ?? 0),
          priority: Number(payload.priority ?? 1),
          active: Boolean(r.active),
        });
      } else if (type === "promo_code") {
        promoCodes.push({
          id: Number(r.id),
          code: String(r.code_or_key),
          discountType:
            payload.discountType === "fixed" ? "fixed" : "pct",
          discountValue: Number(r.amount_or_pct ?? 10),
          validFrom: String(payload.validFrom ?? "2026-12-15"),
          validUntil: String(payload.validUntil ?? "2027-02-28"),
          minNights: Number(r.min_value ?? 1),
          maxRedemptions: Number(r.max_value ?? 100),
          usedCount: Number(r.used_count ?? 0),
          active: Boolean(r.active),
        });
      } else if (type === "calendar_override") {
        calendarOverrides[String(r.code_or_key)] = {
          overrideRate:
            r.amount_or_pct !== null && r.amount_or_pct !== undefined
              ? Number(r.amount_or_pct)
              : null,
          minLos:
            r.min_value !== null && r.min_value !== undefined
              ? Number(r.min_value)
              : null,
          maxLos:
            r.max_value !== null && r.max_value !== undefined
              ? Number(r.max_value)
              : null,
          cta: Boolean(payload.cta),
          ctd: Boolean(payload.ctd),
          stopSell: Boolean(payload.stopSell),
        };
      } else if (type === "guardrail" && r.room_type_id) {
        guardrails[Number(r.room_type_id)] = {
          basePrice:
            r.amount_or_pct !== null && r.amount_or_pct !== undefined
              ? Number(r.amount_or_pct)
              : undefined,
          minFloor: Number(r.min_value ?? 0),
          maxCeiling: Number(r.max_value ?? 0),
        };
      }
    }

    return {
      ok: true,
      ratePlans,
      yieldRules,
      promoCodes,
      calendarOverrides,
      guardrails,
    };
  } catch {
    return empty;
  }
}
