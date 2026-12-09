import { MobilePage } from "@/modules/hotel-operating-system/hos-mobile";
import RoomBookingMobile from "@/modules/hotel-operating-system/room-booking/mobile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default function Page() {
    return (
        <MobilePage current="room-booking">
            <RoomBookingMobile />
        </MobilePage>
    );
}
