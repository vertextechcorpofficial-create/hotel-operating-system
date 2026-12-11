import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NavUser } from "@/components/shared/app-sidebar/nav-user";
import { Button } from "@/components/ui/button";
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { COOKIE_NAME, decodeJwtPayload } from "@/lib/auth-utils";
import RfidAccessControlModule from "@/modules/hotel-operating-system/rfid-access-control";
import {
    RFID_SUBMODULES,
    isRfidSubmodule,
} from "@/modules/hotel-operating-system/rfid-access-control/submodules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function Page({
    params,
}: {
    params: Promise<{ submodule: string }>;
}) {
    const { submodule } = await params;
    if (!isRfidSubmodule(submodule)) notFound();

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
                                RFID &amp; Access Control
                            </BreadcrumbItem>
                            <BreadcrumbSeparator className="hidden md:block" />
                            <BreadcrumbItem>
                                <BreadcrumbPage>{RFID_SUBMODULES[submodule]}</BreadcrumbPage>
                            </BreadcrumbItem>
                        </BreadcrumbList>
                    </Breadcrumb>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <Button asChild size="sm" variant="outline">
                        <Link href="/hos/room-management">Rooms</Link>
                    </Button>
                    <div className="max-w-[36vw] overflow-hidden sm:max-w-none">
                        <NavUser user={user} />
                    </div>
                </div>
            </header>
            <main className="min-h-0 min-w-0 flex-1 overflow-hidden">
                <RfidAccessControlModule view="rfid" page={submodule} />
            </main>
        </div>
    );
}
