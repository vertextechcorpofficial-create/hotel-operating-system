import { MobilePage } from "@/modules/hotel-operating-system/hos-mobile";
import HousekeepingDispatchMobile from "@/modules/hotel-operating-system/housekeeping-dispatch/mobile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default function Page() {
    return (
        <MobilePage current="housekeeping-dispatch">
            <HousekeepingDispatchMobile />
        </MobilePage>
    );
}
