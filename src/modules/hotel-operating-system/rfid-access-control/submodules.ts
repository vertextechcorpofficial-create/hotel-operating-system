/**
 * RFID & Access Control submodules.
 * The slug is the URL part (/hos/rfid-access-control/<slug>) and also the tab id
 * used inside the RFID simulation page (rfid-app.html).
 */
export const RFID_SUBMODULES = {
    issuance: "Keycard Issuance & Encoder",
    registry: "Active Card Registry",
    blacklist: "Lost/Revoked Blacklist",
    "staff-cards": "Staff Master Cards",
    logs: "Access & Power Logs",
    alerts: "Alerts",
    controllers: "Power Controllers",
    reports: "Reports",
    hardware: "Hardware & Energy Policies",
} as const;

export type RfidSubmodule = keyof typeof RFID_SUBMODULES;

export function isRfidSubmodule(value: string): value is RfidSubmodule {
    return Object.prototype.hasOwnProperty.call(RFID_SUBMODULES, value);
}
