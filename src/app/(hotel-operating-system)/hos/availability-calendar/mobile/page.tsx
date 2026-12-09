import { MobilePage } from "@/modules/hotel-operating-system/hos-mobile";
import AvailabilityCalendarMobile from "@/modules/hotel-operating-system/availability-calendar/mobile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default function Page() {
    return (
        <MobilePage current="availability-calendar">
            <AvailabilityCalendarMobile />
        </MobilePage>
    );
}
