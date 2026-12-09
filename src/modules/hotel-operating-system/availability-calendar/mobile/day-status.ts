import { format } from "date-fns";
import type { CalendarData } from "../index";

/**
 * Pure helpers that mirror the desktop TimelineGrid rules for a single day,
 * so the mobile view and the desktop grid always agree:
 *  - a reservation covers check_in_date <= day < check_out_date
 *  - a blocking task covers start..target/actual completion (inclusive),
 *    defaulting to a 1-day block when no end time is set.
 */

type Reservation = NonNullable<CalendarData["reservations"]>[number];
type BlockingTask = NonNullable<CalendarData["blockingTasks"]>[number];

export type RoomDayState =
    | { kind: "free" }
    | { kind: "reserved"; reservation: Reservation }
    | { kind: "blocked"; task: BlockingTask };

const manilaIso = (d: Date = new Date()) => new Date(d.getTime() + 8 * 60 * 60 * 1000).toISOString().replace("Z", "");

const covers = (r: Reservation, day: string) => !!r.check_in_date && !!r.check_out_date && day >= r.check_in_date && day < r.check_out_date;

function taskRange(t: BlockingTask): [string, string] {
    const start = t.start_time || t.created_at || manilaIso();
    let end = t.target_completion_time || t.actual_completion_time;
    if (!end) {
        const e = new Date(start);
        e.setDate(e.getDate() + 1);
        end = manilaIso(e);
    }
    return [format(new Date(start), "yyyy-MM-dd"), format(new Date(end), "yyyy-MM-dd")];
}

export function roomStateOn(data: CalendarData, roomId: number, day: string): RoomDayState {
    const reservation = data.reservations?.find((r) => r.room_id === roomId && covers(r, day));
    if (reservation) return { kind: "reserved", reservation };

    const task = data.blockingTasks?.find((t) => {
        const tRoomId = typeof t.room_id === "object" && t.room_id !== null ? t.room_id.id : t.room_id;
        if (Number(tRoomId) !== Number(roomId)) return false;
        const [s, e] = taskRange(t);
        return day >= s && day <= e;
    });
    if (task) return { kind: "blocked", task };

    return { kind: "free" };
}

/** Reservations booked to a room type but not yet assigned a room, on that day. */
export function unassignedOn(data: CalendarData, typeId: number, day: string): Reservation[] {
    return (data.reservations ?? []).filter((r) => r.room_id === null && r.room_type_id === typeId && covers(r, day));
}

export function guestName(r: Reservation) {
    return [r.guest_id?.first_name, r.guest_id?.last_name].filter(Boolean).join(" ") || "Guest";
}

export function daySummary(data: CalendarData, day: string) {
    let free = 0;
    let reserved = 0;
    let blocked = 0;
    for (const room of data.rooms) {
        const s = roomStateOn(data, room.id, day);
        if (s.kind === "free") free++;
        else if (s.kind === "reserved") reserved++;
        else blocked++;
    }
    return { free, reserved, blocked };
}
