import { cookies } from "next/headers";
import { COOKIE_NAME, decodeJwtPayload } from "@/lib/auth-utils";
import { seed, type Log, type Rate, type Stay, type Status, type Store, type Ticket, type Zone } from "../data";
import { directus, toMillis } from "@/app/api/hos/valet-parking/_lib";

/** Login check used by the [submodule] route. */
export async function getAuthActor() {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  const payload = token ? decodeJwtPayload(token) : null;
  const expired = typeof payload?.exp === "number" && payload.exp * 1000 < Date.now();
  const authenticated = Boolean(payload?.sub && !expired);
  return { authenticated, token: token || "", actor: String(payload?.email ?? payload?.sub ?? "Staff") };
}

// Directus rows, with the column names of the three valet tables.
export interface ZoneRow { id: number; name: string; total_slots: number; ev_slots: number; hourly_rate: string | number; overnight_rate: string | number; event_rate?: string | number | null; active: boolean | null }
interface TicketRow {
  id: number; ticket_number: string; plate_number: string; vehicle_desc: string | null; guest_name: string | null; room_number: string | null;
  zone_id: number; slot_code: string; key_hook_no: string; rate_type: Rate; status: Status; damage_notes: string | null;
  parked_at: string; requested_at: string | null; lobby_at: string | null; settlement_status: string | null;
  charge_amount: string | number | null; settled_at: string | null; waive_reason: string | null;
}
interface LogRow { ticket_id: number; action: string; performed_by: number | null; performed_at: string }
interface StayRow { room_id?: { room_number?: string } | null; reservation_id?: { guest_id?: { first_name?: string; last_name?: string } | null } | null }

const ms = (v: string | null) => (v ? toMillis(v) : undefined);

export const toZone = (r: ZoneRow): Zone => ({
  id: r.id, name: r.name, total: r.total_slots, ev: r.ev_slots,
  hourly: Number(r.hourly_rate), overnight: Number(r.overnight_rate), active: r.active !== false,
});

const toTicket = (r: TicketRow): Ticket => ({
  id: r.ticket_number, dbId: r.id, plate: r.plate_number, car: r.vehicle_desc ?? "", guest: r.guest_name ?? "", room: r.room_number ?? "",
  zone: r.zone_id, slot: Number(r.slot_code), hook: r.key_hook_no, rate: r.rate_type, status: r.status, damage: r.damage_notes ?? "",
  parkedAt: toMillis(r.parked_at), requestedAt: ms(r.requested_at), lobbyAt: ms(r.lobby_at),
  settled: r.settlement_status === "paid" || r.settlement_status === "waived" ? r.settlement_status : undefined,
  amount: r.charge_amount == null ? undefined : Number(r.charge_amount), reason: r.waive_reason ?? undefined, settledAt: ms(r.settled_at),
});

const filter = (f: unknown) => `filter=${encodeURIComponent(JSON.stringify(f))}`;

/** Guests who are checked in right now, taken from the real reservations. Tier is not stored anywhere, so everyone is Regular. */
async function loadStays(): Promise<Stay[]> {
  try {
    const rows = await directus<StayRow[]>(
      `reservation_items_hos?limit=-1&sort=-reservation_id&fields=room_id.room_number,reservation_id.guest_id.first_name,reservation_id.guest_id.last_name&${filter({ reservation_id: { status: { _eq: "Checked-In" } } })}`,
    );
    // The same room can have several old "Checked-In" reservations, so each room is listed once (the newest guest).
    const byRoom = new Map<string, Stay>();
    for (const r of rows) {
      const room = r.room_id?.room_number;
      const g = r.reservation_id?.guest_id;
      if (room && !byRoom.has(room)) byRoom.set(room, { room, guest: `${g?.first_name ?? ""} ${g?.last_name ?? ""}`.trim(), status: "Checked In", tier: "Regular" });
    }
    return [...byRoom.values()];
  } catch {
    return [];
  }
}

/** Reads the whole valet workspace from Directus. If Directus refuses, it says so and returns sample data (never saved). */
export async function getValetWorkspace(_token?: string): Promise<{ source: "directus" | "fallback"; reason?: string; data: Store }> {
  void _token;
  try {
    const [zones, tickets, logs, stays] = await Promise.all([
      directus<ZoneRow[]>("parking_zones_hos?limit=-1&sort=id"),
      directus<TicketRow[]>("valet_tickets_hos?limit=-1&sort=id"),
      directus<LogRow[]>("valet_custody_logs_hos?limit=500&sort=-performed_at"),
      loadStays(),
    ]);
    const numberOf = new Map(tickets.map((t) => [t.id, t.ticket_number]));
    const mappedLogs: Log[] = logs.map((l) => ({
      at: toMillis(l.performed_at), ticket: numberOf.get(l.ticket_id) ?? `#${l.ticket_id}`, action: l.action,
      by: l.performed_by ? `Staff #${l.performed_by}` : "System",
    }));
    return { source: "directus", data: { zones: zones.map(toZone), tickets: tickets.map(toTicket), logs: mappedLogs, stays } };
  } catch (error) {
    const blocked = error instanceof Error && /Directus 40[13]/.test(error.message);
    console.error("Valet workspace fallback:", error);
    return {
      source: "fallback",
      reason: blocked ? "Directus blocked the API token (403)" : "Directus is not reachable",
      data: seed(),
    };
  }
}
