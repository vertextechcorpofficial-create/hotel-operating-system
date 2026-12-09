import type { ReactNode } from "react";
import { NavUser } from "@/components/shared/app-sidebar/nav-user";
import { getMobileHeaderUser } from "../server/header-user";
import { MobileMainMenu } from "./main-menu";
import { HowToPopup } from "./how-to-popup";
import { MOBILE_NAV_ITEMS, type MobileModuleSlug } from "../nav-items";

/**
 * Server frame for every /hos/<module>/mobile page:
 * compact top bar (Menu button, title, help, user) and a scrollable content area.
 * There is no bottom bar: the Menu button opens the main menu with search.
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
                    <MobileMainMenu current={current} />
                    <h1 className="truncate text-base font-semibold">{title}</h1>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                    <HowToPopup current={current} />
                    <div className="max-w-[40vw] overflow-hidden">
                        <NavUser user={user} />
                    </div>
                </div>
            </header>

            <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden pb-[env(safe-area-inset-bottom)]">
                <div className="mx-auto w-full max-w-xl p-4">{children}</div>
            </main>
        </div>
    );
}
