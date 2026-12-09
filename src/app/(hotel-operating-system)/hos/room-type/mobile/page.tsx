import { MobilePage } from "@/modules/hotel-operating-system/hos-mobile";
import RoomTypeMobile from "@/modules/hotel-operating-system/room-type/mobile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default function Page() {
    return (
        <MobilePage current="room-type">
            <RoomTypeMobile />
        </MobilePage>
    );
}
