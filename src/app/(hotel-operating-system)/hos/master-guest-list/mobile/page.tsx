import { MobilePage } from "@/modules/hotel-operating-system/hos-mobile";
import MasterGuestListMobile from "@/modules/hotel-operating-system/master-guest-list/mobile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default function Page() {
    return (
        <MobilePage current="master-guest-list">
            <MasterGuestListMobile />
        </MobilePage>
    );
}
