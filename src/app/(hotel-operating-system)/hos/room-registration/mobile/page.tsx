import { MobilePage } from "@/modules/hotel-operating-system/hos-mobile";
import RoomRegistrationMobile from "@/modules/hotel-operating-system/room-registration/mobile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default function Page() {
    return (
        <MobilePage current="room-registration">
            <RoomRegistrationMobile />
        </MobilePage>
    );
}
