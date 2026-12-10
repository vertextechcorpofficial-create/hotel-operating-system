/**
 * RFID Keycard and Room Power Control.
 * First integration: the finished simulation (rfid-app.html) is shown inside HOS.
 * It keeps its data in the browser; it is not connected to Directus or hardware yet.
 */
export default function RfidAccessControlModule() {
    return <iframe src="/api/hos/rfid/app" title="RFID Keycard and Room Power Control" className="h-full w-full border-0" />;
}
