export const PAGES = {
  "lot-map": "Live Parking Lot Map", "check-in": "Vehicle Check-In", tickets: "Active Valet Tickets",
  retrieval: "Car Retrieval Queue", billing: "Overnight Folio Billing", zones: "Zones & Rates",
  reports: "Reports", "custody-log": "Custody Log", alerts: "Alerts & Departure Check",
} as const;
export type PageKey = keyof typeof PAGES;
export type Status = "parked" | "retrieval_requested" | "at_lobby" | "out_temporary" | "checked_out";
export type Rate = "overnight_folio" | "complimentary" | "hourly_visitor" | "event_pass";
export const label = (s: string) => s.replace(/_/g, " ");
export interface Zone { id: number; name: string; total: number; ev: number; hourly: number; overnight: number; active?: boolean }
export interface Ticket {
  id: string; dbId?: number; plate: string; car: string; guest: string; room: string; zone: number; slot: number; hook: string;
  rate: Rate; status: Status; damage: string; photo?: string; parkedAt: number; requestedAt?: number;
  lobbyAt?: number; settled?: "paid" | "waived"; amount?: number; reason?: string; approver?: string; settledAt?: number;
}
export interface Stay { room: string; guest: string; status: "Checked In" | "Checked Out"; tier: "Gold" | "Regular" }
export interface Log { at: number; ticket: string; action: string; by: string }
export interface Store { zones: Zone[]; tickets: Ticket[]; logs: Log[]; stays: Stay[] }

export const fee = (t: Ticket, z: Zone) =>
  t.rate === "complimentary" ? 0 : t.rate === "overnight_folio" ? z.overnight
    : t.rate === "event_pass" ? 300 : z.hourly * Math.max(1, Math.ceil((Date.now() - t.parkedAt) / 3600000));

export function seed(): Store {
  const ago = (m: number) => Date.now() - m * 60000;
  const zone = (id: number, name: string, total: number, ev: number): Zone => ({ id, name, total, ev, hourly: 50, overnight: 500 });
  return {
    zones: [zone(1, "Basement 1", 20, 2), zone(2, "Basement 2", 20, 2), zone(3, "VIP Driveway", 6, 0), zone(4, "EV Charging", 6, 6)],
    tickets: [
      { id: "VLT-0001", plate: "NBC 1234", car: "Toyota Vios, white", guest: "Maria Santos", room: "204", zone: 1, slot: 1, hook: "K01", rate: "overnight_folio", status: "parked", damage: "Scratch on rear bumper", parkedAt: ago(900) },
      { id: "VLT-0002", plate: "DAE 5678", car: "Honda City, gray", guest: "John Cruz", room: "310", zone: 1, slot: 2, hook: "K02", rate: "overnight_folio", status: "retrieval_requested", damage: "", parkedAt: ago(300), requestedAt: ago(9) },
      { id: "VLT-0003", plate: "GAB 2468", car: "Ford Everest, black", guest: "Walk-in", room: "", zone: 3, slot: 1, hook: "K03", rate: "hourly_visitor", status: "parked", damage: "", parkedAt: ago(95) },
    ],
    logs: [900, 300, 95].map((m, i) => ({ at: ago(m), ticket: `VLT-000${i + 1}`, action: "checked in", by: "Sample valet" })),
    stays: [
      { room: "204", guest: "Maria Santos", status: "Checked In", tier: "Regular" },
      { room: "310", guest: "John Cruz", status: "Checked In", tier: "Regular" },
      { room: "412", guest: "Ana Reyes", status: "Checked In", tier: "Gold" },
    ],
  };
}
