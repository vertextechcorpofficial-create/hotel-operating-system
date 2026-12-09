import { MobilePage } from "@/modules/hotel-operating-system/hos-mobile";
import ShiftLedgerMobile from "@/modules/hotel-operating-system/shift-ledger/mobile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default function Page() {
    return (
        <MobilePage current="shift-ledger">
            <ShiftLedgerMobile />
        </MobilePage>
    );
}
