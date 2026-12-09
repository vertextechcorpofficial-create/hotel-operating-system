"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ChevronRight, Menu, Monitor, SearchX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { desktopHref, mobileHref, searchMobileItems, type MobileModuleSlug } from "../nav-items";
import { MobileSearch } from "./ui";

/**
 * Main menu for every /hos/<module>/mobile screen. Replaces the old bottom bar.
 * A menu button in the top bar opens a full-height panel: a branded header, a search box,
 * and one roomy row per module (like the room lists in popular hotel apps).
 * Enter opens the first match. Behaviour and wording are unchanged from the first version.
 */
export function MobileMainMenu({ current }: { current: MobileModuleSlug }) {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const results = useMemo(() => searchMobileItems(query), [query]);

    const handleOpenChange = (next: boolean) => {
        setOpen(next);
        if (!next) setQuery("");
    };

    const openFirstMatch = () => {
        const first = results[0];
        if (!first) return;
        handleOpenChange(false);
        if (first.slug !== current) router.push(mobileHref(first.slug));
    };

    return (
        <>
            <Button
                type="button"
                onClick={() => setOpen(true)}
                aria-haspopup="dialog"
                aria-label="Menu"
                className="h-10 w-10 shrink-0 rounded-2xl p-0 shadow-sm"
            >
                <Menu className="h-5 w-5" aria-hidden />
            </Button>

            <Sheet open={open} onOpenChange={handleOpenChange}>
                <SheetContent
                    side="left"
                    showCloseButton={false}
                    className="w-full gap-0 border-r-0 pb-[env(safe-area-inset-bottom)] sm:max-w-md"
                >
                    <SheetHeader className="relative flex-row items-center justify-between gap-3 overflow-hidden bg-primary px-4 pb-8 pt-[calc(1rem+env(safe-area-inset-top))] text-primary-foreground">
                        <div className="relative z-10 min-w-0">
                            <SheetTitle className="hos-display text-2xl font-bold text-primary-foreground">Menu</SheetTitle>
                            <SheetDescription className="text-primary-foreground/75">Front desk modules</SheetDescription>
                        </div>
                        <SheetClose asChild>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="relative z-10 h-10 w-10 shrink-0 rounded-full text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
                                aria-label="Close menu"
                            >
                                <X className="h-5 w-5" aria-hidden />
                            </Button>
                        </SheetClose>

                        {/* Bay-wave edge, decorative only */}
                        <svg aria-hidden viewBox="0 0 400 24" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-5 w-full text-background">
                            <path fill="currentColor" d="M0 24V12C50 0 100 0 150 10s100 14 150 4 70-12 100-4v22z" />
                        </svg>
                        <span aria-hidden className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-[hsl(var(--hos-brass))]/25" />
                    </SheetHeader>

                    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-4 pt-1">
                        <div
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    openFirstMatch();
                                }
                            }}
                        >
                            <MobileSearch value={query} onChange={setQuery} placeholder="Search modules (try “folio” or “cleaning”)" />
                        </div>

                        <p className="flex items-center gap-2 px-1 pt-1 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground" aria-live="polite">
                            <span aria-hidden className="h-3 w-1 rounded-full bg-[hsl(var(--hos-brass))]" />
                            {query.trim() ? `${results.length} ${results.length === 1 ? "match" : "matches"}` : "All modules"}
                        </p>

                        {results.length === 0 ? (
                            <div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed border-border bg-card/60 px-6 py-10 text-center">
                                <SearchX className="h-6 w-6 text-muted-foreground" aria-hidden />
                                <p className="text-sm font-medium">No module matches “{query.trim()}”</p>
                                <p className="text-xs text-muted-foreground">Try a different word, like a guest, room or cash.</p>
                            </div>
                        ) : (
                            <ul className="space-y-2">
                                {results.map((item) => {
                                    const Icon = item.icon;
                                    const active = item.slug === current;
                                    return (
                                        <li key={item.slug}>
                                            <Link
                                                href={mobileHref(item.slug)}
                                                onClick={() => handleOpenChange(false)}
                                                aria-current={active ? "page" : undefined}
                                                className={cn(
                                                    "relative flex min-h-[4.25rem] items-center gap-3 overflow-hidden rounded-2xl border p-3 pr-2 transition-all active:scale-[0.99]",
                                                    active
                                                        ? "border-primary/40 bg-accent shadow-sm"
                                                        : "border-border/70 bg-card hover:border-primary/30 hover:bg-accent/50",
                                                )}
                                            >
                                                {active ? <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-[hsl(var(--hos-brass))]" /> : null}
                                                <span
                                                    className={cn(
                                                        "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl",
                                                        active ? "bg-primary text-primary-foreground" : "bg-secondary text-primary",
                                                    )}
                                                >
                                                    <Icon className="h-5 w-5" aria-hidden />
                                                </span>
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate text-[15px] font-semibold leading-tight">{item.label}</span>
                                                    <span className="mt-0.5 line-clamp-2 block text-xs leading-snug text-muted-foreground">{item.description}</span>
                                                </span>
                                                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground/70" aria-hidden />
                                            </Link>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>

                    <div className="border-t border-border/70 bg-background px-4 py-3">
                        <Link
                            href={desktopHref(current)}
                            className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-border/80 bg-card text-sm font-medium text-muted-foreground transition-colors hover:border-primary/30 hover:text-foreground"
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
