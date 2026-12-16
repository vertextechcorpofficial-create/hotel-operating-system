import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { NavUser } from "@/components/shared/app-sidebar/nav-user";
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { COOKIE_NAME, decodeJwtPayload } from "@/lib/auth-utils";
import MaintenanceModule from "@/modules/hotel-operating-system/maintenance-engineering";
import { PAGES, type PageKey } from "@/modules/hotel-operating-system/maintenance-engineering/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function Page({
    params,
}: {
    params: Promise<{ submodule: string }>;
}) {
    const { submodule } = await params;
    if (!Object.hasOwn(PAGES, submodule)) notFound();

    const token = (await cookies()).get(COOKIE_NAME)?.value;
    const payload = token ? decodeJwtPayload(token) : null;
    const email = typeof payload?.email === "string" ? payload.email : "";
    const user = { name: email || "User", email, avatar: "/avatars/shadcn.jpg" };

    return (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background px-3 sm:h-16 sm:px-4">
                <div className="flex min-w-0 items-center gap-2">
                    <SidebarTrigger className="-ml-1 shrink-0" />
                    <Breadcrumb>
                        <BreadcrumbList>
                            <BreadcrumbItem className="hidden md:block">HOS</BreadcrumbItem>
                            <BreadcrumbSeparator className="hidden md:block" />
                            <BreadcrumbItem className="hidden md:block">
                                Maintenance &amp; Engineering
                            </BreadcrumbItem>
                            <BreadcrumbSeparator className="hidden md:block" />
                            <BreadcrumbItem>
                                <BreadcrumbPage>{PAGES[submodule as PageKey]}</BreadcrumbPage>
                            </BreadcrumbItem>
                        </BreadcrumbList>
                    </Breadcrumb>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <div className="max-w-[36vw] overflow-hidden sm:max-w-none">
                        <NavUser user={user} />
                    </div>
                </div>
            </header>
            <main className="min-h-0 min-w-0 flex-1 overflow-hidden">
                <MaintenanceModule page={submodule as PageKey} />
            </main>
        </div>
    );
}
