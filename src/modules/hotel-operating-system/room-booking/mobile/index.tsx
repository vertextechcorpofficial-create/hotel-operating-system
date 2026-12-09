"use client";

import { BookingForm } from "../components/booking-form";

/**
 * Mobile Room Booking.
 *
 * Intentionally reuses the desktop BookingForm: it already stacks to one column
 * below the `lg` breakpoint, and it owns the pricing, guest lookup, PayMongo QR
 * and review steps. Re-implementing that logic for mobile would create a second
 * copy of the money rules to keep in sync. Only the page chrome is mobile here.
 */
export default function RoomBookingMobile() {
    return (
        <div className="space-y-4 pb-4">
            <div>
                <h2 className="text-2xl font-bold tracking-tight">New booking</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">Future stay or walk-in check-in.</p>
            </div>
            <div className="min-w-0 [&_.lg\:sticky]:static">
                <BookingForm />
            </div>
        </div>
    );
}
