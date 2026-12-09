import type { ReactNode } from "react";
import Link from "next/link";
import { Monitor } from "lucide-react";
import { NavUser } from "@/components/shared/app-sidebar/nav-user";
import { getMobileHeaderUser } from "../server/header-user";
import { MobileBottomNav } from "./bottom-nav";
import { HowToPopup } from "./how-to-popup";
import { MOBILE_NAV_ITEMS, desktopHref, type MobileModuleSlug } from "../nav-items";

/**
 * Server frame for every /hos/<module>/mobile page:
 * compact top bar, scrollable content, bottom navigation.
 * No SidebarTrigger on purpose: the sidebar links go to the desktop pages.
 * Lives inside the existing (hotel-operating-system) layout, so the sidebar,
 * lock overlay and middleware checks all still apply.
 */
export async function MobilePage({ current, children }: { current: MobileModuleSlug; children: ReactNode }) {
    const user = await getMobileHeaderUser();
    const title = MOBILE_NAV_ITEMS.find((i) => i.slug === current)?.label ?? "HOS";

    return (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-muted/30">
            <header className="relative z-10 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background px-3">
                <div className="flex min-w-0 items-center gap-2">
                    <Link
                        href={desktopHref(current)}
                        aria-label="Open desktop version"
                        className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        <Monitor className="h-4 w-4" aria-hidden />
                    </Link>
                    <h1 className="truncate text-base font-semibold">{title}</h1>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                    <HowToPopup current={current} />
                    <div className="max-w-[40vw] overflow-hidden">
                        <NavUser user={user} />
                    </div>
                </div>
            </header>

            <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden">
                <div className="mx-auto w-full max-w-xl p-4">{children}</div>
            </main>

            <MobileBottomNav current={current} />
        </div>
    );
}
