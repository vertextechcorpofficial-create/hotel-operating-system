"use server";

import { directus } from "../lib/directus";
import { createItem, createItems, readItems, updateItem, updateItems } from "@directus/sdk";
import { initiatePaymentSession } from "./payment/paymongo.service";
import { bookingSchema, BookingFormValues } from "../schema/booking.schema";
import {
  addDaysISO,
  computeNightlyRate,
  validatePromo,
} from "@/modules/hotel-operating-system/rate-management/lib/rate-engine";
import {
  appendRateAudit,
  getRateWorkspace,
  syncPromoCodeToDirectus,
} from "@/modules/hotel-operating-system/rate-management/lib/rate-store";

// --- STRICT INTERFACES FOR DOMAIN TYPE SAFETY ---

interface BookingTransactionPayload {
  roomIds: number[];
  roomTypeId: number;
  roomDetails: Array<{ id: number; name: string; price: number }>;
  totalNights: number;
  checkin: string;
  checkout: string;
  total: number;
  adults: number;
  children: number;
  promoCode?: string;
}

interface DirectusRoom {
  id: number;
  type_id: number;
}

interface DirectusReservationItem {
  id?: number;
  reservation_id: string | number;
  room_id: number;
  night_date: string;
  adults_count: number;
  children_count: number;
}

interface DirectusGuest {
  id: string | number;
  first_name: string;
  last_name: string;
  email: string;
  contact_number: string;
}

interface DirectusReservationHeader {
  id: string | number;
  guest_id: string | number;
  check_in: string;
  check_out: string;
  total_amount: number;
  status: "pending" | "paid" | "cancelled";
}

interface InventoryBookingRecord {
  night_date: string;
  room_id: number;
}

export async function getLockedReservationIds(): Promise<(string | number)[]> {
  const d = new Date(Date.now() - 15 * 60 * 1000);
  const manilaDate = new Date(d.getTime() + 8 * 60 * 60 * 1000);
  const fifteenMinsAgo = manilaDate.toISOString().replace('Z', '');

  const reservations = await directus.request<DirectusReservationHeader[]>(
    readItems("reservations_hos", {
      filter: {
        _or: [
          { status: { _eq: "paid" } },
          { status: { _eq: "confirmed" } },
          {
            _and: [
              { status: { _eq: "pending" } },
              { created_at: { _gte: fifteenMinsAgo } }
            ]
          }
        ]
      },
      fields: ["id"],
      limit: -1
    })
  );

  return reservations.map(r => r.id);
}

export async function cleanupExpiredPendingReservations(): Promise<void> {
  const d = new Date(Date.now() - 15 * 60 * 1000);
  const manilaDate = new Date(d.getTime() + 8 * 60 * 60 * 1000);
  const fifteenMinsAgo = manilaDate.toISOString().replace('Z', '');

  const expiredReservations = await directus.request<DirectusReservationHeader[]>(
    readItems("reservations_hos", {
      filter: {
        _and: [
          { status: { _eq: "pending" } },
          { created_at: { _lt: fifteenMinsAgo } }
        ]
      },
      fields: ["id"],
      limit: -1
    })
  );

  if (expiredReservations && expiredReservations.length > 0) {
    const expiredIds = expiredReservations.map(r => r.id);
    await directus.request(
      updateItems("reservations_hos", expiredIds as string[], {
        status: "cancelled"
      })
    );
    console.log(`Cleaned up expired pending reservations:`, expiredIds);
  }
}

/**
 * Dynamically fetches valid inventory capacity and bookings matching the month and guest configuration
 */
export async function getMonthlyInventory(
  year: number, 
  month: number, 
  adults: number = 2, 
  children: number = 0
): Promise<{ capacity: number; bookings: InventoryBookingRecord[] }> {
  try {
    const startDate = new Date(year, month, 1).toISOString().split("T")[0];
    const endDate = new Date(year, month + 1, 1).toISOString().split("T")[0];

    const eligibleRooms = await directus.request<DirectusRoom[]>(
      readItems("rooms_hos", {
        filter: {
          type_id: {
            max_adults: { _gte: adults },
            max_children: { _gte: children }
          }
        },
        fields: ["id"]
      })
    );

    const eligibleRoomIds = eligibleRooms.map((room) => room.id);

    if (eligibleRoomIds.length === 0) {
      return { capacity: 0, bookings: [] };
    }

    const lockedReservationIds = await getLockedReservationIds();

    const activeBookings = await directus.request<InventoryBookingRecord[]>(
      readItems("reservation_items_hos", {
        filter: {
          _and: [
            { night_date: { _gte: startDate } },
            { night_date: { _lt: endDate } },
            { room_id: { _in: eligibleRoomIds } },
            { reservation_id: { _in: lockedReservationIds.length > 0 ? lockedReservationIds : [-1] } }
          ]
        },
        fields: ["night_date", "room_id"]
      })
    );

    return {
      capacity: eligibleRoomIds.length,
      bookings: activeBookings || []
    };
  } catch (error) {
    console.error("Database inventory lookup execution failure:", error);
    return { capacity: 0, bookings: [] };
  }
}

/**
 * Resolves or creates global guest identity data matrices securely
 */
async function getOrCreateGuest(data: BookingFormValues): Promise<string | number> {
  const existingGuests = await directus.request<DirectusGuest[]>(
    readItems("guests_hos", { filter: { email: { _eq: data.email } } })
  );
  
  if (existingGuests && existingGuests.length > 0) {
    const existingId = existingGuests[0].id;
    await directus.request(
      updateItem("guests_hos", existingId, {
        first_name: data.firstName,
        last_name: data.lastName,
        contact_number: data.phone,
      })
    );
    return existingId;
  }
  
  const newGuest = await directus.request<DirectusGuest>(
    createItem("guests_hos", {
      first_name: data.firstName,
      last_name: data.lastName,
      email: data.email,
      contact_number: data.phone,
    })
  );
  return newGuest.id;
}

/**
 * Finds IDs of rooms that are NOT booked during the selected range.
 */
async function getAvailableRoomIds(typeId: number, checkin: string, checkout: string): Promise<number[]> {
  const allRooms = await directus.request<DirectusRoom[]>(
    readItems("rooms_hos", { filter: { type_id: { _eq: typeId } } })
  );

  const lockedReservationIds = await getLockedReservationIds();

  const bookedItems = await directus.request<Array<{ room_id: number }>>(
    readItems("reservation_items_hos", {
      filter: {
        _and: [
          { night_date: { _gte: checkin } },
          { night_date: { _lt: checkout } },
          { reservation_id: { _in: lockedReservationIds.length > 0 ? lockedReservationIds : [-1] } }
        ]
      },
      fields: ['room_id']
    })
  );

  const bookedRoomIds = new Set<number>(bookedItems.map((item) => item.room_id));

  const availableIds = allRooms
    .filter((room) => !bookedRoomIds.has(room.id))
    .map((room) => room.id);

  return availableIds;
}

/**
 * Orchestrates localized database record initialization and links to PayMongo checkout generation hooks.
 */
export async function createBookingTransaction(
  data: BookingFormValues, 
  details: BookingTransactionPayload
): Promise<{ success: boolean; id?: string | number; checkoutUrl?: string; error?: string }> {
  let createdReservationId: string | number | null = null;
  try {
    const validatedData = bookingSchema.parse(data);
    await cleanupExpiredPendingReservations();

    // 1. Validate dates strictly in UTC date-only math
    const [cy, cm, cd] = (details.checkin || "").split("-").map(Number);
    const [oy, om, od] = (details.checkout || "").split("-").map(Number);
    if (!cy || !cm || !cd || !oy || !om || !od) {
      throw new Error("Invalid check-in or check-out date.");
    }
    const startMs = Date.UTC(cy, cm - 1, cd);
    const endMs = Date.UTC(oy, om - 1, od);
    const now = new Date();
    const todayMs = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    if (startMs < todayMs) {
      throw new Error("Check-in date cannot be in the past.");
    }
    if (endMs <= startMs) {
      throw new Error("Check-out date must be after check-in date.");
    }

    const dates: string[] = [];
    for (let ms = startMs; ms < endMs; ms += 86_400_000) {
      dates.push(new Date(ms).toISOString().split("T")[0]);
    }

    const guestId = await getOrCreateGuest(validatedData);

    // 2. Map requested room types to available physical rooms
    const typeAllocations: Record<number, number> = {};
    for (const roomTypeId of details.roomIds) {
      typeAllocations[roomTypeId] = (typeAllocations[roomTypeId] || 0) + 1;
    }

    if (Object.keys(typeAllocations).length === 0) {
      throw new Error("Please select at least one room.");
    }

    const physicalRoomAllocations: Array<{ roomTypeId: number; physicalRoomId: number }> = [];

    for (const [roomTypeIdStr, countRequested] of Object.entries(typeAllocations)) {
      const roomTypeId = Number(roomTypeIdStr);
      const availablePhysicalIds = await getAvailableRoomIds(roomTypeId, details.checkin, details.checkout);

      if (availablePhysicalIds.length < countRequested) {
        const roomTypeName = details.roomDetails.find(r => r.id === roomTypeId)?.name || `Type ${roomTypeId}`;
        throw new Error(`Rooms for ${roomTypeName} are no longer available for these dates.`);
      }

      const allocatedForType = availablePhysicalIds.slice(0, countRequested);
      for (const physicalRoomId of allocatedForType) {
        physicalRoomAllocations.push({ roomTypeId, physicalRoomId });
      }
    }

    // 3. Recompute pricing server-side from Directus room_types_hos (never trust client total)
    const requestedTypeIds = Object.keys(typeAllocations).map(Number);
    const roomTypes = await directus.request<Array<{ id: number; name?: string; price: string | number }>>(
      readItems("room_types_hos", {
        filter: { id: { _in: requestedTypeIds } },
        fields: ["id", "name", "price"],
      })
    );
    const priceByType = new Map<number, { name: string; price: number }>();
    for (const rt of roomTypes) {
      priceByType.set(rt.id, { name: rt.name || `Room ${rt.id}`, price: parseFloat(String(rt.price)) || 0 });
    }

    let trueNumericTotal = 0;
    const roomNamesList: string[] = [];
    const rateWs = await getRateWorkspace().catch(() => null);
    const matchedRateCodes: string[] = [];

    for (const [roomTypeIdStr, countRequested] of Object.entries(typeAllocations)) {
      const rt = priceByType.get(Number(roomTypeIdStr));
      if (!rt || rt.price <= 0) {
        throw new Error("Invalid room type selected.");
      }

      const normalized = rt.name.trim().toLowerCase();
      const matchedRateType = rateWs?.roomTypes.find(
        (r) =>
          r.name.toLowerCase() === normalized ||
          normalized.includes(r.name.toLowerCase()) ||
          r.name.toLowerCase().includes(normalized)
      );

      if (matchedRateType && rateWs) {
        matchedRateCodes.push(matchedRateType.code);
        let cur = details.checkin;
        for (let i = 0; i < dates.length; i++) {
          const calc = computeNightlyRate(
            matchedRateType.code,
            cur,
            rateWs.roomTypes,
            rateWs.rateRules
          );
          trueNumericTotal += calc.finalRate * countRequested;
          cur = addDaysISO(cur, 1);
        }
      } else {
        trueNumericTotal += rt.price * countRequested * dates.length;
      }

      roomNamesList.push(countRequested > 1 ? `${rt.name} x${countRequested}` : rt.name);
    }

    let validatedPromo: NonNullable<ReturnType<typeof validatePromo>["promo"]> | null = null;
    const cleanedPromo = (details.promoCode || "").trim().toUpperCase();
    if (cleanedPromo && rateWs) {
      const primaryCode = matchedRateCodes[0] || rateWs.roomTypes[0]?.code || "DLX-K";
      const pr = validatePromo(
        cleanedPromo,
        primaryCode,
        dates.length,
        trueNumericTotal,
        details.checkin,
        rateWs.promoCodes
      );
      if (!pr.valid || !pr.promo) {
        throw new Error(pr.msg || `Promo code "${cleanedPromo}" is invalid.`);
      }
      validatedPromo = pr.promo;
      trueNumericTotal = Math.max(0, trueNumericTotal - pr.discount);
    }

    trueNumericTotal = Math.round(trueNumericTotal * 100) / 100;
    if (isNaN(trueNumericTotal) || trueNumericTotal < 0) {
      throw new Error("Unable to compute valid reservation total.");
    }

    // 4. Insert the tracking metadata header as "pending"
    const reservation = await directus.request<DirectusReservationHeader>(
      createItem("reservations_hos", {
        guest_id: guestId,
        check_in: details.checkin,
        check_out: details.checkout,
        total_amount: trueNumericTotal,
        booking_source: "web",
        status: "pending",
      })
    );
    createdReservationId = reservation.id;

    // 5. Draft physical unit items to populate relational schema bindings
    const itemsToCreate: DirectusReservationItem[] = [];
    for (const alloc of physicalRoomAllocations) {
      for (const date of dates) {
        itemsToCreate.push({
          reservation_id: reservation.id,
          room_id: alloc.physicalRoomId,
          night_date: date,
          adults_count: Math.max(1, Number(details.adults ?? 2)),
          children_count: Math.max(0, Number(details.children ?? 0)),
        });
      }
    }

    await directus.request(createItems("reservation_items_hos", itemsToCreate));

    const roomNamesDisplay: string = roomNamesList.join(", ");

    if (validatedData.requestAirportPickup) {
      try {
        await directus.request(
          createItem("transport_bookings_hos", {
            booking_code: `TRN-WEB-${reservation.id}`,
            reservation_id: `RES-${reservation.id}`,
            guest_name: `${validatedData.firstName} ${validatedData.lastName}`,
            room: roomNamesDisplay || "Pending Room Assignment",
            folio_id: null,
            service_type: "Airport Pickup",
            flight_no: validatedData.flightNumber?.trim() || "TBD",
            flight_status: "On Time",
            date: details.checkin,
            pickup_time: validatedData.pickupTime || "14:00",
            duration_mins: 45,
            pax: Math.max(1, Number(details.adults ?? 2) + Number(details.children ?? 0)),
            pickup_location: validatedData.airportTerminal || "NAIA Terminal 3",
            dropoff_location: "Manila Bayfront Hotel, Pasay City",
            vehicle_id: "",
            driver_id: "",
            rate: 2500,
            status: "Requested",
            billed: 0,
            billing_ref: null,
            audit_log: [
              {
                timestamp: new Date().toISOString(),
                actor: "Guest Web Booking",
                action: "Requested NAIA Pickup",
                detail: `Queued from online booking #${reservation.id} (${validatedData.airportTerminal || "NAIA Terminal 3"})`,
              },
            ],
          })
        );
      } catch (trnErr) {
        console.warn("Non-blocking transport concierge queue error:", trnErr);
      }
    }

    // 6. --- CONNECT TO THE PAYMONGO SESSION GATEWAY ---

    const paymentSession = await initiatePaymentSession({
      amount: trueNumericTotal,
      guestName: `${validatedData.firstName} ${validatedData.lastName}`,
      guestEmail: validatedData.email,
      guestPhone: validatedData.phone,
      roomName: roomNamesDisplay,
      reservationId: reservation.id.toString(),
    });

    if (!paymentSession.success || !paymentSession.checkoutUrl) {
      throw new Error(paymentSession.error || "The processing financial gateway rejected token authorization initialization.");
    }

    if (validatedPromo) {
      try {
        validatedPromo.usedCount += 1;
        await syncPromoCodeToDirectus(validatedPromo, false);
        await appendRateAudit(
          "Guest Web Checkout",
          "Public Guest",
          `promo_codes_hos (${validatedPromo.code})`,
          `Redeemed on RES-${reservation.id} (${validatedPromo.usedCount}/${validatedPromo.totalCap})`,
          "Guest checkout promo redemption"
        );
      } catch (promoErr) {
        console.warn("Non-blocking promo usage increment warning:", promoErr);
      }
    }

    return { 
      success: true, 
      id: reservation.id, 
      checkoutUrl: paymentSession.checkoutUrl 
    };

  } catch (error: unknown) {
    if (createdReservationId != null) {
      try {
        await directus.request(
          updateItem("reservations_hos", createdReservationId, { status: "cancelled" })
        );
      } catch (cancelErr) {
        console.error("Failed to cancel orphaned pending reservation:", cancelErr);
      }
    }
    console.error("Booking Transaction Failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "An unexpected backend error stalled initialization protocols.",
    };
  }
}

/**
 * Dynamically determines the actual availability of room types for a specified date range
 */
export async function getRoomTypesAvailability(
  checkin: string,
  checkout: string
): Promise<Record<number, { available: boolean; remaining: number }>> {
  try {
    if (!checkin || !checkout) {
      return {};
    }

    const allRooms = await directus.request<DirectusRoom[]>(
      readItems("rooms_hos", { fields: ["id", "type_id"] })
    );

    const lockedReservationIds = await getLockedReservationIds();

    const bookedItems = await directus.request<Array<{ room_id: number }>>(
      readItems("reservation_items_hos", {
        filter: {
          _and: [
            { night_date: { _gte: checkin } },
            { night_date: { _lt: checkout } },
            { reservation_id: { _in: lockedReservationIds.length > 0 ? lockedReservationIds : [-1] } }
          ]
        },
        fields: ['room_id']
      })
    );

    const bookedRoomIds = new Set<number>(bookedItems.map((item) => item.room_id));

    const roomsByType: Record<number, number[]> = {};
    for (const room of allRooms) {
      if (!roomsByType[room.type_id]) {
        roomsByType[room.type_id] = [];
      }
      roomsByType[room.type_id].push(room.id);
    }

    const availabilityMap: Record<number, { available: boolean; remaining: number }> = {};
    for (const [typeIdStr, roomIds] of Object.entries(roomsByType)) {
      const typeId = Number(typeIdStr);
      const availableRooms = roomIds.filter(id => !bookedRoomIds.has(id));
      availabilityMap[typeId] = {
        available: availableRooms.length > 0,
        remaining: availableRooms.length
      };
    }

    return availabilityMap;
  } catch (error) {
    console.error("Failed to check room types availability:", error);
    return {};
  }
}
