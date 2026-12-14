"use client";

import Link from "next/link";
import { BookingForm } from "./components/booking-form";
import { ArrowLeft, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function RoomBookingModule() {
    return (
        <div className="p-4 md:p-6 space-y-6 w-full max-w-[1800px] mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header Section */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
                <div className="space-y-1.5">
                    <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 flex items-center justify-center shrink-0">
                            <Sparkles className="h-5 w-5" />
                        </span>
                        <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-foreground">Room Booking</h1>
                    </div>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                        Book a guest for a future stay or perform an immediate check-in for walk-in arrivals.
                    </p>
                </div>

                <Button asChild variant="outline" className="self-start sm:self-auto rounded-xl text-xs font-semibold shadow-2xs h-9 px-3.5">
                    <Link href="/hos/availability-calendar">
                        <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                        Back to Availability Calendar
                    </Link>
                </Button>
            </div>

            {/* Form Section */}
            <BookingForm />
        </div>
    );
}
