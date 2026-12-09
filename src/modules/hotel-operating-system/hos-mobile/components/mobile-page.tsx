import type { ReactNode } from "react";
import { NavUser } from "@/components/shared/app-sidebar/nav-user";
import { getMobileHeaderUser } from "../server/header-user";
import { MobileMainMenu } from "./main-menu";
import { MobileTheme } from "./mobile-theme";
import { HowToPopup } from "./how-to-popup";
import { MOBILE_NAV_ITEMS, type MobileModuleSlug } from "../nav-items";

/**
 * Server frame for every /hos/<module>/mobile page:
 * slim top bar (menu button, title, help, user) and a scrollable content area.
 * There is no bottom bar: the menu button opens the main menu with search.
 * No SidebarTrigger on purpose: the sidebar links go to the desktop pages.
 * Lives inside the existing (hotel-operating-system) layout, so the sidebar,
 * lock overlay and middleware checks all still apply.
 * <MobileTheme /> switches on the Manila Bayfront look for as long as this page is open.
 */
export async function MobilePage({ current, children }: { current: MobileModuleSlug; children: ReactNode }) {
    const user = await getMobileHeaderUser();
    const title = MOBILE_NAV_ITEMS.find((i) => i.slug === current)?.label ?? "HOS";

    return (
        <div className="hos-canvas flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <MobileTheme />

            <header className="relative z-10 flex h-14 shrink-0 items-center gap-2 bg-background/85 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/70">
                <MobileMainMenu current={current} />
                <h1 className="hos-display min-w-0 flex-1 truncate text-lg font-bold leading-none">{title}</h1>
                <div className="flex shrink-0 items-center gap-0.5">
                    <HowToPopup current={current} />
                    <div className="hos-user-compact">
                        <NavUser user={user} />
                    </div>
                </div>
                <span
                    aria-hidden
                    className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[hsl(var(--hos-brass))] to-transparent opacity-70"
                />
            </header>

            <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden pb-[env(safe-area-inset-bottom)]">
                <div className="mx-auto w-full max-w-xl p-4">{children}</div>
            </main>
        </div>
    );
}
