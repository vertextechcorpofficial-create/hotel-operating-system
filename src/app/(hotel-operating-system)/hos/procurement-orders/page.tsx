import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { NavUser } from "@/components/shared/app-sidebar/nav-user";
import { ProcurementOrdersModule } from "@/modules/hotel-operating-system/procurement";
import { buildProcurementSnapshot } from "@/modules/hotel-operating-system/procurement/lib/procurement-store";
import { getProcurementHeaderUser } from "@/modules/hotel-operating-system/procurement/lib/page-helper";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function ProcurementOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ prId?: string }>;
}) {
  const [headerUser, initialSnapshot, params] = await Promise.all([
    getProcurementHeaderUser(),
    buildProcurementSnapshot(),
    searchParams,
  ]);

  const parsedPrId = params.prId ? Number(params.prId) : null;
  const initialPreselectedPrId =
    parsedPrId && Number.isFinite(parsedPrId) && parsedPrId > 0
      ? parsedPrId
      : null;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <header className="relative z-10 flex h-14 shrink-0 items-center justify-between border-b shadow-sm bg-background sm:h-16 overflow-hidden">
        <div className="flex h-full min-w-0 items-center gap-2 px-3 sm:px-4 overflow-hidden">
          <SidebarTrigger className="-ml-1 shrink-0" />
          <Separator
            orientation="vertical"
            className="hidden sm:block mr-2 data-[orientation=vertical]:h-4 shrink-0"
          />
          <div className="min-w-0 overflow-hidden">
            <Breadcrumb>
              <BreadcrumbList className="min-w-0 overflow-hidden">
                <BreadcrumbItem className="hidden md:block shrink-0">
                  <BreadcrumbLink href="/hos/front-desk-dashboard">
                    HOS
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden md:block shrink-0" />
                <BreadcrumbItem className="min-w-0 overflow-hidden">
                  <BreadcrumbPage className="truncate max-w-[56vw] sm:max-w-[60vw] md:max-w-none">
                    Purchase Orders
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>
        </div>
        <div className="flex h-full items-center gap-3 px-2 sm:px-4 shrink-0 max-w-[60vw] sm:max-w-none overflow-hidden">
          <NavUser user={headerUser} />
        </div>
      </header>
      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden">
        <ProcurementOrdersModule
          initialSnapshot={initialSnapshot}
          initialPreselectedPrId={initialPreselectedPrId}
        />
      </main>
    </div>
  );
}
