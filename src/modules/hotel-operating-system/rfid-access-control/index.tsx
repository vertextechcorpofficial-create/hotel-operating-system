/**
 * RFID Keycard and Room Power Control.
 * First integration: the finished simulation (rfid-app.html) is shown inside HOS.
 * It keeps its data in the browser; it is not connected to Directus or hardware yet.
 */
export default function RfidAccessControlModule({ view }: { view: "rooms" | "rfid" }) {
    return (
        <iframe
            src={`/api/hos/rfid/app?view=${view}#${view === "rooms" ? "rooms" : "registry"}`}
            title={view === "rooms" ? "Room Management" : "RFID & Access Control"}
            className="h-full w-full border-0"
        />
    );
}
