"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Menu, Monitor, SearchX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { desktopHref, mobileHref, searchMobileItems, type MobileModuleSlug } from "../nav-items";
import { MobileSearch } from "./ui";

/**
 * Main menu for every /hos/<module>/mobile screen. Replaces the old bottom bar.
 * A clear "Menu" button in the top bar opens a full-height panel with a search box
 * and one tile per module. Enter opens the first match.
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
                variant="outline"
                onClick={() => setOpen(true)}
                aria-haspopup="dialog"
                className="h-9 shrink-0 gap-1.5 rounded-full px-3 font-semibold"
            >
                <Menu className="h-4 w-4" aria-hidden />
                Menu
            </Button>

            <Sheet open={open} onOpenChange={handleOpenChange}>
                <SheetContent
                    side="left"
                    showCloseButton={false}
                    className="w-full gap-0 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] sm:max-w-md"
                >
                    <SheetHeader className="flex-row items-center justify-between gap-3 border-b px-4 py-3">
                        <div className="min-w-0">
                            <SheetTitle className="text-lg">Menu</SheetTitle>
                            <SheetDescription>Front desk modules</SheetDescription>
                        </div>
                        <SheetClose asChild>
                            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label="Close menu">
                                <X className="h-5 w-5" aria-hidden />
                            </Button>
                        </SheetClose>
                    </SheetHeader>

                    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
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

                        <p className="px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground" aria-live="polite">
                            {query.trim() ? `${results.length} ${results.length === 1 ? "match" : "matches"}` : "All modules"}
                        </p>

                        {results.length === 0 ? (
                            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center">
                                <SearchX className="h-6 w-6 text-muted-foreground" aria-hidden />
                                <p className="text-sm font-medium">No module matches “{query.trim()}”</p>
                                <p className="text-xs text-muted-foreground">Try a different word, like a guest, room or cash.</p>
                            </div>
                        ) : (
                            <ul className="grid grid-cols-2 gap-3">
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
                                                    "flex h-full min-h-32 flex-col gap-3 rounded-2xl border bg-card p-3 shadow-sm transition-colors active:bg-muted",
                                                    active ? "border-primary bg-primary/10" : "hover:bg-muted/50",
                                                )}
                                            >
                                                <span
                                                    className={cn(
                                                        "flex h-10 w-10 items-center justify-center rounded-xl",
                                                        active ? "bg-primary text-primary-foreground" : "bg-muted text-foreground",
                                                    )}
                                                >
                                                    <Icon className="h-5 w-5" aria-hidden />
                                                </span>
                                                <span className="min-w-0">
                                                    <span className="block text-sm font-semibold leading-tight">{item.label}</span>
                                                    <span className="mt-1 line-clamp-2 block text-xs text-muted-foreground">{item.description}</span>
                                                </span>
                                            </Link>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>

                    <div className="border-t px-4 py-3">
                        <Link
                            href={desktopHref(current)}
                            className="flex items-center justify-center gap-2 rounded-xl p-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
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
