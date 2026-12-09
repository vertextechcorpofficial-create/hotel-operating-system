"use client";

import Link from "next/link";
import { useState } from "react";
import { Monitor, MoreHorizontal } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { MOBILE_NAV_ITEMS, desktopHref, mobileHref, type MobileModuleSlug } from "../nav-items";

export function MobileBottomNav({ current }: { current: MobileModuleSlug }) {
    const [moreOpen, setMoreOpen] = useState(false);
    const primary = MOBILE_NAV_ITEMS.filter((i) => i.primary);
    const secondary = MOBILE_NAV_ITEMS.filter((i) => !i.primary);
    const moreActive = secondary.some((i) => i.slug === current);

    return (
        <>
            <nav
                aria-label="HOS mobile navigation"
                className="shrink-0 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 pb-[env(safe-area-inset-bottom)]"
            >
                <ul className="grid grid-cols-5">
                    {primary.map((item) => {
                        const active = item.slug === current;
                        const Icon = item.icon;
                        return (
                            <li key={item.slug}>
                                <Link
                                    href={mobileHref(item.slug)}
                                    aria-current={active ? "page" : undefined}
                                    className={cn(
                                        "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                                        active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                                    )}
                                >
                                    <Icon className="h-5 w-5" aria-hidden />
                                    <span className="max-w-full truncate px-1">{item.shortLabel}</span>
                                </Link>
                            </li>
                        );
                    })}
                    <li>
                        <button
                            type="button"
                            onClick={() => setMoreOpen(true)}
                            aria-haspopup="dialog"
                            className={cn(
                                "flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                                moreActive ? "text-primary" : "text-muted-foreground hover:text-foreground",
                            )}
                        >
                            <MoreHorizontal className="h-5 w-5" aria-hidden />
                            <span>More</span>
                        </button>
                    </li>
                </ul>
            </nav>

            <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
                <SheetContent side="bottom" className="rounded-t-2xl pb-[calc(1rem+env(safe-area-inset-bottom))]">
                    <SheetHeader>
                        <SheetTitle>More modules</SheetTitle>
                        <SheetDescription>Front desk tools</SheetDescription>
                    </SheetHeader>
                    <ul className="grid grid-cols-2 gap-2 px-4">
                        {secondary.map((item) => {
                            const Icon = item.icon;
                            const active = item.slug === current;
                            return (
                                <li key={item.slug}>
                                    <Link
                                        href={mobileHref(item.slug)}
                                        onClick={() => setMoreOpen(false)}
                                        aria-current={active ? "page" : undefined}
                                        className={cn(
                                            "flex items-center gap-3 rounded-xl border p-3 text-sm font-medium transition-colors",
                                            active ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted",
                                        )}
                                    >
                                        <Icon className="h-5 w-5 shrink-0" aria-hidden />
                                        <span className="truncate">{item.shortLabel}</span>
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                    <div className="px-4 pt-2">
                        <Link
                            href={desktopHref(current)}
                            className="flex items-center justify-center gap-2 rounded-xl p-3 text-sm text-muted-foreground hover:bg-muted"
                        >
                            <Monitor className="h-4 w-4" aria-hidden />
                            Open desktop version of this page
                        </Link>
                    </div>
                </SheetContent>
            </Sheet>
        </>
    );
}
