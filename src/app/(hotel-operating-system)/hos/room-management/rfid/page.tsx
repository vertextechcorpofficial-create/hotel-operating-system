import { redirect } from "next/navigation";

/**
 * RFID & Access Control is now its own module at /hos/rfid-access-control.
 * This old path is kept so existing links and the Room Management buttons still work.
 */
export default function Page() {
    redirect("/hos/rfid-access-control/registry");
}
