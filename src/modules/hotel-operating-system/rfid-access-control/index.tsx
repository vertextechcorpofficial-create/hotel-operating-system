/**
 * RFID Keycard and Room Power Control.
 * First integration: the finished simulation (rfid-app.html) is shown inside HOS.
 * It keeps its data in the browser; it is not connected to Directus or hardware yet.
 *
 * `page` (optional) opens a specific tab of the simulation, for example "registry".
 * Without it, the old defaults are used ("rooms" for Room Management, "registry" for RFID).
 */
export default function RfidAccessControlModule({
    view,
    page,
}: {
    view: "rooms" | "rfid";
    page?: string;
}) {
    const hash = page ?? (view === "rooms" ? "rooms" : "registry");
    return (
        <iframe
            src={`/api/hos/rfid/app?view=${view}#${hash}`}
            title={view === "rooms" ? "Room Management" : "RFID & Access Control"}
            className="h-full w-full border-0"
        />
    );
}
