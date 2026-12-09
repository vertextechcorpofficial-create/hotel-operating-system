import type { ReactNode } from "react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { NavUser } from "@/components/shared/app-sidebar/nav-user";
import { getMobileHeaderUser } from "../server/header-user";
import { MobileBottomNav } from "./bottom-nav";
import { MOBILE_NAV_ITEMS, type MobileModuleSlug } from "../nav-items";

/**
 * Server frame for every /hos/<module>/mobile page:
 * compact top bar, scrollable content, bottom navigation.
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
                    <SidebarTrigger className="-ml-1 shrink-0" />
                    <h1 className="truncate text-base font-semibold">{title}</h1>
                </div>
                <div className="max-w-[45vw] shrink-0 overflow-hidden">
                    <NavUser user={user} />
                </div>
            </header>

            <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden">
                <div className="mx-auto w-full max-w-xl p-4">{children}</div>
            </main>

            <MobileBottomNav current={current} />
        </div>
    );
}
