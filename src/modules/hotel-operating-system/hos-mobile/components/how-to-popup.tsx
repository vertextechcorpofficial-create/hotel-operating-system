"use client";

import { useEffect, useState } from "react";
import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { MOBILE_NAV_ITEMS, type MobileModuleSlug } from "../nav-items";

/**
 * First-visit "how to use" pop-up for every /hos/<module>/mobile screen.
 * - Opens automatically when the person enters the screen.
 * - "Don't show this again" is remembered per screen in this browser (localStorage).
 * - The ? button in the top bar reopens it any time.
 * No RBAC yet, so this is per browser, not per account.
 */

const COMMON_TIPS = [
    "Use the bottom bar to switch screens. Tap More for the rest.",
    "The monitor icon in the top bar opens the desktop version of this screen.",
];

const SCREEN_TIPS: Record<MobileModuleSlug, string[]> = {
    "front-desk-dashboard": [
        "Switch between Arrivals and Departures with the two buttons under the search box.",
        "Tap Check-in on an arrival to register the guest.",
        "On a departure, tap Extend to add nights, or Folio / Out to review charges and check the guest out.",
        "Tap Walk-in to book a guest who is at the desk now.",
    ],
    "availability-calendar": [
        "Tap a day in the week strip to see every room's status for that day.",
        "Use the arrows to move a week back or forward. Tap the date range to jump to today.",
        "Use the Floor buttons to show one floor only.",
    ],
    "master-guest-list": [
        "Search by name, email, or phone number.",
        "Tap a guest to see contact details and stay history.",
        "Tap Show more at the bottom to load more guests.",
    ],
    "room-booking": [
        "Fill in the dates, room type, and guest details from top to bottom.",
        "Check the summary before you confirm. Prices are calculated for you.",
        "Scroll down for the payment step.",
    ],
    "room-registration": [
        "Search by room number or type, or filter with the type buttons.",
        "Tap Add to register a new room.",
        "Use the three-dot menu on a room to edit or delete it.",
    ],
    "room-type": [
        "Each card shows the price, capacity, and bed type.",
        "Tap Add to create a room type.",
        "Use the three-dot menu to edit or delete a type.",
    ],
    "housekeeping-dispatch": [
        "Open shows tasks that aren't completed. Use the status and type buttons to filter.",
        "Tap the big button on a task to move it to the next step.",
        "Tap Task to create a new cleaning or maintenance task.",
    ],
    "shift-ledger": [
        "Open a shift before taking payments, and close it when you're done.",
        "The cards show starting cash, expected cash, revenue, and held liabilities.",
        "Filter the list to see only payments or only charges.",
    ],
};

const storageKey = (slug: MobileModuleSlug) => `hos-mobile-howto-hidden:${slug}`;

function isHidden(slug: MobileModuleSlug): boolean {
    try {
        return window.localStorage.getItem(storageKey(slug)) === "1";
    } catch {
        return false;
    }
}

function setHidden(slug: MobileModuleSlug, hidden: boolean) {
    try {
        if (hidden) window.localStorage.setItem(storageKey(slug), "1");
        else window.localStorage.removeItem(storageKey(slug));
    } catch {
        // Storage can be blocked (private window). The pop-up just shows again next time.
    }
}

export function HowToPopup({ current }: { current: MobileModuleSlug }) {
    const [open, setOpen] = useState(false);
    const [dontShow, setDontShow] = useState(false);

    const title = MOBILE_NAV_ITEMS.find((i) => i.slug === current)?.label ?? "HOS";

    useEffect(() => {
        // Read localStorage after mount (it doesn't exist on the server), in a callback.
        const id = setTimeout(() => {
            const hidden = isHidden(current);
            setDontShow(hidden);
            if (!hidden) setOpen(true);
        }, 0);
        return () => clearTimeout(id);
    }, [current]);

    const handleOpenChange = (next: boolean) => {
        setOpen(next);
        if (!next) setHidden(current, dontShow);
    };

    return (
        <>
            <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 shrink-0 text-muted-foreground"
                aria-label="How to use this screen"
                onClick={() => setOpen(true)}
            >
                <CircleHelp className="h-4 w-4" aria-hidden />
            </Button>

            <Dialog open={open} onOpenChange={handleOpenChange}>
                <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>How to use {title}</DialogTitle>
                        <DialogDescription>A quick guide for this screen.</DialogDescription>
                    </DialogHeader>

                    <ol className="space-y-3 text-sm">
                        {[...SCREEN_TIPS[current], ...COMMON_TIPS].map((tip, i) => (
                            <li key={tip} className="flex gap-3">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium">{i + 1}</span>
                                <span className="pt-0.5">{tip}</span>
                            </li>
                        ))}
                    </ol>

                    <div className="flex items-center gap-3 rounded-lg border p-3">
                        <Checkbox id={`howto-hide-${current}`} checked={dontShow} onCheckedChange={(v) => setDontShow(v === true)} className="h-5 w-5" />
                        <Label htmlFor={`howto-hide-${current}`} className="flex-1 cursor-pointer text-sm">
                            Don&apos;t show this again
                        </Label>
                    </div>

                    <DialogFooter>
                        <Button type="button" className="h-11 w-full" onClick={() => handleOpenChange(false)}>
                            Got it
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
