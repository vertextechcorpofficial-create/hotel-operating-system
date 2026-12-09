import { MobilePage } from "@/modules/hotel-operating-system/hos-mobile";
import FrontDeskDashboardMobile from "@/modules/hotel-operating-system/front-desk-dashboard/mobile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default function Page() {
    return (
        <MobilePage current="front-desk-dashboard">
            <FrontDeskDashboardMobile />
        </MobilePage>
    );
}
