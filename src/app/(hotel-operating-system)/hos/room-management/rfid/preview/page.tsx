import { cookies } from "next/headers";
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
import RfidPreview from "@/modules/hotel-operating-system/rfid-access-control/preview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function Page() {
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
                            <BreadcrumbItem>
                                <BreadcrumbPage>RFID &amp; Access Control</BreadcrumbPage>
                            </BreadcrumbItem>
                        </BreadcrumbList>
                    </Breadcrumb>
                </div>
                <div className="max-w-[48vw] shrink-0 overflow-hidden sm:max-w-none">
                    <NavUser user={user} />
                </div>
            </header>
            <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4">
                <RfidPreview />
            </main>
        </div>
    );
}
