"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import type {
  GuestMatchOption,
  InventoryItem,
  LostFoundItem,
  StaffFinderOption,
  TurnoverTask,
} from "../types";
import {
  ALLOWED_PHOTO_TYPES,
  DESIGNATED_SECURE_VAULTS,
  MAX_PHOTO_BYTES,
  STANDARD_STORAGE_BINS,
} from "../lib/linen-engine";

export function LogFoundItemModal({
  open,
  systemDate,
  guests,
  staffList = [],
  submitting,
  onClose,
  onSubmit,
}: {
  open: boolean;
  systemDate: string;
  guests: GuestMatchOption[];
  staffList?: StaffFinderOption[];
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    description: string;
    foundDate: string;
    locationType: "Room" | "Public Area";
    location: string;
    finderId: string;
    storageBin: string;
    highValue: boolean;
    guestId: string | null;
    guestName: string | null;
  }) => void;
}) {
  const defaultStaffId = staffList[0]?.id || "EMP-104";
  const [locType, setLocType] = useState<"Room" | "Public Area">("Room");
  const [room, setRoom] = useState(guests[0]?.room || "Room 304");
  const [publicArea, setPublicArea] = useState("");
  const [foundDate, setFoundDate] = useState(systemDate);
  const [description, setDescription] = useState("");
  const [finderMode, setFinderMode] = useState<"staff" | "client">("staff");
  const [finderStaffId, setFinderStaffId] = useState(defaultStaffId);
  const [finderClientName, setFinderClientName] = useState("");
  const [highValue, setHighValue] = useState(false);
  const [storagePreset, setStoragePreset] = useState<string>(
    STANDARD_STORAGE_BINS[0]
  );
  const [customStorageBin, setCustomStorageBin] = useState("");
  const [photoMsg, setPhotoMsg] = useState<{
    text: string;
    tone: "muted" | "ok" | "err";
  }>({
    text: "Optional visual evidence for claim verification.",
    tone: "muted",
  });
  const [formErr, setFormErr] = useState<string | null>(null);

  if (!open) return null;

  const matchedGuest =
    locType === "Room" ? guests.find((g) => g.room === room) || null : null;

  const handleToggleHighValue = (checked: boolean) => {
    setHighValue(checked);
    setStoragePreset(
      checked ? DESIGNATED_SECURE_VAULTS[0] : STANDARD_STORAGE_BINS[0]
    );
    setCustomStorageBin("");
  };

  const handlePhotoChange = (file: File | undefined) => {
    if (!file) {
      setPhotoMsg({
        text: "Optional visual evidence for claim verification.",
        tone: "muted",
      });
      return;
    }
    if (
      !ALLOWED_PHOTO_TYPES.includes(
        file.type as (typeof ALLOWED_PHOTO_TYPES)[number]
      )
    ) {
      setPhotoMsg({
        text: "Error: Only JPG, PNG, or WEBP files are allowed.",
        tone: "err",
      });
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoMsg({
        text: "Error: File exceeds 2 MB limit.",
        tone: "err",
      });
      return;
    }
    setPhotoMsg({ text: `Validated photo: ${file.name}`, tone: "ok" });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    const trimmedDesc = description.trim();
    const resolvedFinder =
      finderMode === "staff"
        ? (finderStaffId.trim() || defaultStaffId).toUpperCase()
        : finderClientName.trim()
        ? `Client: ${finderClientName.trim()}`
        : "";
    const trimmedStorage =
      storagePreset === "__CUSTOM__"
        ? customStorageBin.trim()
        : storagePreset.trim();
    const loc = locType === "Room" ? room : publicArea.trim();
    const hasSpamRepeat = (val: string) => /(.)\1{5,}/.test(val);

    if (!foundDate || foundDate < "2025-01-01" || foundDate > systemDate) {
      setFormErr(`Found date must be between 2025-01-01 and ${systemDate}.`);
      return;
    }
    if (
      !loc ||
      (locType === "Public Area" &&
        (!/^[A-Za-z0-9][A-Za-z0-9\s.,'&()/#-]{1,79}$/.test(loc) ||
          !/[A-Za-z]{2,}/.test(loc) ||
          hasSpamRepeat(loc)))
    ) {
      setFormErr(
        "Area / Location must start with a letter or number and contain valid location text (e.g. Main Lobby)."
      );
      return;
    }
    if (
      trimmedDesc.length < 3 ||
      !/[A-Za-z]{2,}/.test(trimmedDesc) ||
      hasSpamRepeat(trimmedDesc)
    ) {
      setFormErr(
        "Item description must be 3–120 characters with meaningful words (no repeated spam characters)."
      );
      return;
    }
    if (finderMode === "staff") {
      if (!/^[A-Za-z]{2,6}-\d{2,6}$/.test(resolvedFinder)) {
        setFormErr("Please select a valid Company Staff member.");
        return;
      }
    } else if (
      finderClientName.trim().length < 2 ||
      !/[A-Za-z]{2,}/.test(finderClientName.trim()) ||
      hasSpamRepeat(finderClientName.trim())
    ) {
      setFormErr(
        "Please enter a valid Guest / Client name (at least 2 letters, no spam characters)."
      );
      return;
    }
    if (
      trimmedStorage.length < 3 ||
      trimmedStorage.length > 35 ||
      !/[A-Za-z]{2,}/.test(trimmedStorage) ||
      hasSpamRepeat(trimmedStorage)
    ) {
      setFormErr(
        "Storage Bin / Vault must be 3–35 characters without repeated spam characters."
      );
      return;
    }
    if (highValue && !trimmedStorage.toLowerCase().includes("vault")) {
      setFormErr("High-value items must be assigned to a Secure Vault location.");
      return;
    }
    onSubmit({
      description: trimmedDesc,
      foundDate,
      locationType: locType,
      location: loc,
      finderId: resolvedFinder,
      storageBin: trimmedStorage,
      highValue,
      guestId: matchedGuest?.id ?? null,
      guestName: matchedGuest?.name ?? null,
    });
  };

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto no-print animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-xl border border-border shadow-xl max-w-2xl w-full overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-foreground">
              Log Found Item
            </h2>
            <p className="text-xs text-muted-foreground">
              Create a custody record in the Lost &amp; Found Registry
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs"
        >
          {formErr ? (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 font-medium">
              {formErr}
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-border cursor-pointer has-[:checked]:border-[#1a68ff] has-[:checked]:bg-blue-50/40 dark:has-[:checked]:bg-blue-950/30">
              <input
                type="radio"
                name="locType"
                checked={locType === "Room"}
                onChange={() => setLocType("Room")}
                className="mt-0.5 text-[#1a68ff]"
              />
              <div>
                <div className="font-semibold text-foreground">Guest Room</div>
                <div className="text-muted-foreground">
                  Auto-matches recent guest checkouts
                </div>
              </div>
            </label>
            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-border cursor-pointer has-[:checked]:border-[#1a68ff] has-[:checked]:bg-blue-50/40 dark:has-[:checked]:bg-blue-950/30">
              <input
                type="radio"
                name="locType"
                checked={locType === "Public Area"}
                onChange={() => setLocType("Public Area")}
                className="mt-0.5 text-[#1a68ff]"
              />
              <div>
                <div className="font-semibold text-foreground">
                  Public Area (Lobby / Pool)
                </div>
                <div className="text-muted-foreground">
                  No guest profile link required
                </div>
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {locType === "Room" ? (
              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Room Number <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <select
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                >
                  {guests.map((g) => (
                    <option key={g.id} value={g.room}>
                      {g.room} — {g.name} (Checkout {g.checkoutDate})
                    </option>
                  ))}
                  <option value="Room 105">
                    Room 105 (No Checkout Match)
                  </option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Area / Location <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={publicArea}
                  onChange={(e) => setPublicArea(e.target.value)}
                  placeholder="e.g. Main Lobby, Pool Deck, Gym"
                  className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a68ff]"
                />
              </div>
            )}

            <div>
              <label className="block font-semibold text-foreground mb-1">
                Found Date <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                type="date"
                required
                min="2025-01-01"
                max={systemDate}
                value={foundDate}
                onChange={(e) => setFoundDate(e.target.value)}
                className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a68ff]"
              />
            </div>
          </div>

          <div className="p-3 rounded-lg bg-muted/40 border border-border text-muted-foreground">
            {locType === "Public Area" ? (
              "Public Area item: no guest profile link required."
            ) : matchedGuest ? (
              <>
                Auto-matched guest:{" "}
                <strong className="text-foreground">{matchedGuest.name}</strong>{" "}
                ({matchedGuest.id}) • Checkout {matchedGuest.checkoutDate}
              </>
            ) : (
              `No recent checkout match for ${room}.`
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-foreground mb-1">
                Item Description <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={120}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. iPhone 15 Pro Titanium in clear case"
                className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a68ff]"
              />
            </div>
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block font-semibold text-foreground">
                  {finderMode === "staff" ? "Finder Staff *" : "Guest / Client Reporter *"}
                </label>
                <div className="inline-flex rounded-md border border-border bg-muted p-0.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setFinderMode("staff")}
                    className={`px-1.5 py-0.5 rounded font-semibold transition cursor-pointer ${
                      finderMode === "staff"
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Staff
                  </button>
                  <button
                    type="button"
                    onClick={() => setFinderMode("client")}
                    className={`px-1.5 py-0.5 rounded font-semibold transition cursor-pointer ${
                      finderMode === "client"
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Guest/Client
                  </button>
                </div>
              </div>
              {finderMode === "staff" ? (
                <select
                  value={finderStaffId}
                  onChange={(e) => setFinderStaffId(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                >
                  {staffList.length > 0 ? (
                    staffList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.id} — {s.name} ({s.dept})
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="EMP-104">EMP-104 — Rico Dela Cruz (Housekeeping)</option>
                      <option value="EMP-105">EMP-105 — Liza Aquino (Housekeeping)</option>
                      <option value="EMP-106">EMP-106 — Dante Soriano (Security)</option>
                      <option value="EMP-101">EMP-101 — Camille Bautista (Front Desk)</option>
                    </>
                  )}
                </select>
              ) : (
                <input
                  type="text"
                  required
                  maxLength={70}
                  value={finderClientName}
                  onChange={(e) => setFinderClientName(e.target.value)}
                  placeholder="e.g. Juan Dela Cruz (Hotel Guest)"
                  className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a68ff]"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <label className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 cursor-pointer">
              <input
                type="checkbox"
                checked={highValue}
                onChange={(e) => handleToggleHighValue(e.target.checked)}
                className="mt-0.5 rounded text-amber-600"
              />
              <div>
                <div className="font-semibold text-amber-900 dark:text-amber-200">
                  High-Value Item (Vault Required)
                </div>
                <div className="text-amber-800/80 dark:text-amber-300/80">
                  Electronics, jewelry, cash, passports. Flags Supervisor
                  verification.
                </div>
              </div>
            </label>
            <div className="space-y-2">
              <label className="block font-semibold text-foreground mb-1">
                {highValue ? "Designated Secure Vault *" : "Storage Bin / Secure Vault *"}
              </label>
              <select
                value={storagePreset}
                onChange={(e) => setStoragePreset(e.target.value)}
                className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              >
                {!highValue ? (
                  <optgroup label="Standard Storage Bins">
                    {STANDARD_STORAGE_BINS.map((bin) => (
                      <option key={bin} value={bin}>
                        {bin}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                <optgroup label="Designated Secure Vaults (High-Value)">
                  {DESIGNATED_SECURE_VAULTS.map((vault) => (
                    <option key={vault} value={vault}>
                      {vault}
                    </option>
                  ))}
                </optgroup>
                <option value="__CUSTOM__">Custom Bin / Vault Location...</option>
              </select>
              {storagePreset === "__CUSTOM__" ? (
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={35}
                  value={customStorageBin}
                  onChange={(e) => setCustomStorageBin(e.target.value)}
                  placeholder={
                    highValue
                      ? "e.g. Secure Vault V-04 (2F)"
                      : "e.g. Bin C-04 (Pool Storage)"
                  }
                  className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a68ff]"
                />
              ) : null}
            </div>
          </div>

          <div>
            <label className="block font-semibold text-foreground mb-1">
              Item Photo (JPG, PNG, WEBP • Max 2 MB)
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handlePhotoChange(e.target.files?.[0])}
              className="w-full text-xs text-muted-foreground file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-border file:bg-muted file:text-foreground file:font-medium hover:file:bg-muted/80"
            />
            <p
              className={`text-[11px] mt-1 ${
                photoMsg.tone === "err"
                  ? "text-rose-600 dark:text-rose-400 font-semibold"
                  : photoMsg.tone === "ok"
                  ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                  : "text-muted-foreground"
              }`}
            >
              {photoMsg.text}
            </p>
          </div>

          <div className="pt-4 border-t border-border flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-medium text-muted-foreground hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg font-semibold bg-[#1a68ff] text-white hover:bg-[#1557d6] disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Save Found Item"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ClaimModal({
  item,
  submitting,
  onClose,
  onConfirm,
}: {
  item: LostFoundItem | null;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (id: string, name: string, govId: string, notes: string) => void;
}) {
  const [name, setName] = useState(item?.guestName || "");
  const [govId, setGovId] = useState("");
  const [notes, setNotes] = useState("");
  const [formErr, setFormErr] = useState<string | null>(null);

  if (!item) return null;

  const handleClaimSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    const trimmedName = name.trim();
    const trimmedGovId = govId.trim();
    const trimmedNotes = notes.trim();
    const hasSpamRepeat = (val: string) => /(.)\1{5,}/.test(val);

    if (
      trimmedName.length < 2 ||
      !/[A-Za-z]{2,}/.test(trimmedName) ||
      hasSpamRepeat(trimmedName)
    ) {
      setFormErr(
        "Claimant Full Name must contain valid alphabetic characters (no numbers-only or spam)."
      );
      return;
    }
    if (
      trimmedGovId.replace(/[^A-Za-z0-9]/g, "").length < 6 ||
      hasSpamRepeat(trimmedGovId)
    ) {
      setFormErr(
        "Government ID / Passport Number must be at least 6 alphanumeric characters (e.g. PH-Passport P8821045A)."
      );
      return;
    }
    if (trimmedNotes && hasSpamRepeat(trimmedNotes)) {
      setFormErr("Verification notes cannot contain repeated spam characters.");
      return;
    }
    onConfirm(item.id, trimmedName, trimmedGovId, trimmedNotes);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 no-print animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-xl border border-border shadow-xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-foreground">
              Verify Identity &amp; Mark Claimed
            </h2>
            <p className="text-xs text-muted-foreground">
              Logs claimant ID and generates printable claim receipt.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <form
          onSubmit={handleClaimSubmit}
          className="p-6 space-y-4 text-xs"
        >
          {formErr ? (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 font-medium">
              {formErr}
            </div>
          ) : null}
          <div>
            <label className="block font-semibold text-foreground mb-1">
              Claimant Full Name <span className="text-red-500 dark:text-red-400">*</span>
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Maria Clara Santos"
              className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 focus:outline-none focus:border-[#1a68ff]"
            />
          </div>
          <div>
            <label className="block font-semibold text-foreground mb-1">
              Government ID / Passport Number <span className="text-red-500 dark:text-red-400">*</span>
            </label>
            <input
              type="text"
              required
              minLength={6}
              maxLength={80}
              value={govId}
              onChange={(e) => setGovId(e.target.value)}
              placeholder="e.g. PH-Passport P8821045A (min 6 chars)"
              className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 font-mono focus:outline-none focus:border-[#1a68ff]"
            />
          </div>
          <div>
            <label className="block font-semibold text-foreground mb-1">
              Verification Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Verified photo ID at Front Desk"
              className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 focus:outline-none focus:border-[#1a68ff]"
            />
          </div>
          <div className="pt-3 border-t border-border flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-medium text-muted-foreground hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Confirm Claim"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ReceiptModal({
  item,
  onClose,
}: {
  item: LostFoundItem | null;
  onClose: () => void;
}) {
  if (!item || !item.claimant) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-xl border border-border shadow-xl max-w-xl w-full overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between no-print">
          <h2 className="text-base font-bold text-foreground">
            Lost &amp; Found Claim Receipt
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg bg-[#1a68ff] hover:bg-[#1557d6] text-xs font-semibold text-white"
            >
              Print Receipt
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground p-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        <div className="p-6 space-y-5 text-xs">
          <div className="flex justify-between border-b border-border pb-3">
            <div>
              <div className="font-bold text-sm text-foreground">
                VOS Sync — Hotel Operations System
              </div>
              <div className="text-muted-foreground">
                Official Lost &amp; Found Claim Receipt
              </div>
            </div>
            <div className="text-right font-mono">
              <div className="font-bold text-foreground">{item.id}</div>
              <div className="text-muted-foreground">
                {item.claimant.timestamp}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 bg-muted/40 p-4 rounded-lg border border-border">
            <div>
              <span className="text-muted-foreground block">
                Item Description
              </span>
              <strong className="text-foreground">{item.description}</strong>
            </div>
            <div>
              <span className="text-muted-foreground block">
                Storage Location
              </span>
              <strong className="text-foreground">{item.storageBin}</strong>
            </div>
            <div>
              <span className="text-muted-foreground block">Claimant Name</span>
              <strong className="text-foreground">{item.claimant.name}</strong>
            </div>
            <div>
              <span className="text-muted-foreground block">
                Verified Gov ID
              </span>
              <strong className="font-mono text-foreground">
                {item.claimant.govId}
              </strong>
            </div>
            <div>
              <span className="text-muted-foreground block">
                Releasing Officer
              </span>
              <strong className="text-foreground">
                {item.claimant.officer}
              </strong>
            </div>
            <div>
              <span className="text-muted-foreground block">
                Original Location
              </span>
              <strong className="text-foreground">{item.location}</strong>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-8 pt-6">
            <div className="border-t border-border pt-1.5 text-muted-foreground">
              Claimant Signature
            </div>
            <div className="border-t border-border pt-1.5 text-muted-foreground">
              Officer Signature
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function StockAuditModal({
  open,
  inventory,
  initialSku,
  submitting,
  onClose,
  onSave,
}: {
  open: boolean;
  inventory: InventoryItem[];
  initialSku: string | null;
  submitting: boolean;
  onClose: () => void;
  onSave: (
    sku: string,
    cleanStock: number,
    soiledStock: number,
    reason: string
  ) => void;
}) {
  const defaultItem =
    inventory.find((i) => i.sku === initialSku) || inventory[0];
  const [sku, setSku] = useState(defaultItem?.sku || "");
  const [clean, setClean] = useState<number | "">(defaultItem?.cleanStock ?? 0);
  const [soiled, setSoiled] = useState<number | "">(defaultItem?.soiledStock ?? 0);
  const [reason, setReason] = useState("");

  if (!open || !defaultItem) return null;

  const activeItem = inventory.find((i) => i.sku === sku) || defaultItem;

  const handleSkuChange = (nextSku: string) => {
    setSku(nextSku);
    const found = inventory.find((i) => i.sku === nextSku);
    if (found) {
      setClean(found.cleanStock);
      setSoiled(found.soiledStock);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 no-print animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-xl border border-border shadow-xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-foreground">
              Stock Audit / Adjustment
            </h2>
            <p className="text-xs text-muted-foreground">
              Supervisor / Manager physical count adjustment
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave(
              activeItem.sku,
              Math.max(0, Number(clean) || 0),
              Math.max(0, Number(soiled) || 0),
              reason
            );
          }}
          className="p-6 space-y-4 text-xs"
        >
          <div>
            <label className="block font-semibold text-foreground mb-1">
              Inventory Item
            </label>
            <select
              value={activeItem.sku}
              onChange={(e) => handleSkuChange(e.target.value)}
              className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
            >
              {inventory.map((i) => (
                <option key={i.sku} value={i.sku}>
                  {i.sku} — {i.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Clean / In-Stock <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                required
                value={clean}
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, "").slice(0, 5);
                  setClean(raw === "" ? "" : Math.min(10000, Number(raw)));
                }}
                className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 focus:outline-none focus:border-[#1a68ff]"
              />
            </div>
            {activeItem.category === "Linens" ? (
              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Soiled Count <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={soiled}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/\D/g, "").slice(0, 5);
                    setSoiled(raw === "" ? "" : Math.min(10000, Number(raw)));
                  }}
                  className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 focus:outline-none focus:border-[#1a68ff]"
                />
              </div>
            ) : null}
          </div>
          <div>
            <label className="block font-semibold text-foreground mb-1">
              Adjustment Reason <span className="text-red-500 dark:text-red-400">*</span>
            </label>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Monthly linen par audit reconciliation"
              className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 focus:outline-none focus:border-[#1a68ff]"
            />
          </div>
          <div className="pt-3 border-t border-border flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-medium text-muted-foreground hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg font-semibold bg-[#1a68ff] text-white hover:bg-[#1557d6] disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Save Adjustment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function TurnoverSyncModal({
  open,
  tasks,
  submitting,
  onClose,
  onComplete,
  onReopenQa,
}: {
  open: boolean;
  tasks: TurnoverTask[];
  submitting: boolean;
  onClose: () => void;
  onComplete: (taskId: string) => void;
  onReopenQa: (taskId: string) => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto no-print animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-xl border border-border shadow-xl max-w-2xl w-full overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-foreground">
              Room Turnover Sync
            </h2>
            <p className="text-xs text-muted-foreground">
              Connected to Housekeeping Dispatch • Auto-deducts consumables
              &amp; shifts clean linens to soiled
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-4 text-xs">
          <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200">
            <strong>Idempotency Rule:</strong> Completing a room turnover
            deducts standard consumables and shifts clean linens to soiled once.
            Use <strong>Reopen Task (QA Test)</strong> on a completed room to
            verify that re-completing prevents double-deduction.
          </div>
          <div className="space-y-3">
            {tasks.map((t) => (
              <div
                key={t.id}
                className="p-3.5 rounded-lg border border-border bg-muted/40 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="font-bold text-foreground">
                    {t.room}{" "}
                    <span className="font-mono text-muted-foreground font-normal">
                      ({t.id})
                    </span>
                  </div>
                  <div className="text-muted-foreground">
                    Guest: {t.guest} • Status:{" "}
                    <strong className="text-foreground">{t.status}</strong>{" "}
                    {t.deducted ? (
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        [Stock Deducted]
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {t.status !== "Completed" ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => onComplete(t.id)}
                      className="px-3 py-1.5 rounded-lg font-semibold bg-[#1a68ff] hover:bg-[#1557d6] text-white disabled:opacity-50"
                    >
                      Complete Turnover
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => onReopenQa(t.id)}
                      className="px-3 py-1.5 rounded-lg font-semibold bg-amber-100 dark:bg-amber-900/50 hover:bg-amber-200 dark:hover:bg-amber-900 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 disabled:opacity-50"
                    >
                      Reopen Task (QA Test)
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function LaundryReturnModal({
  open,
  inventory,
  submitting,
  onClose,
  onProcess,
}: {
  open: boolean;
  inventory: InventoryItem[];
  submitting: boolean;
  onClose: () => void;
  onProcess: () => void;
}) {
  if (!open) return null;
  const linens = inventory.filter((i) => i.category === "Linens");

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 no-print animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-xl border border-border shadow-xl max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-foreground">
              Laundry Return Batch
            </h2>
            <p className="text-xs text-muted-foreground">
              Connected to Laundry &amp; Valet • Returns soiled linens to clean
              stock
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-4 text-xs">
          <div className="space-y-2.5">
            {linens.map((l) => (
              <div
                key={l.sku}
                className="flex items-center justify-between p-3 rounded-lg bg-muted/40 border border-border"
              >
                <div>
                  <div className="font-semibold text-foreground">{l.name}</div>
                  <div className="text-muted-foreground">
                    Clean: {l.cleanStock} • Soiled Pending:{" "}
                    <strong className="text-amber-700 dark:text-amber-400">
                      {l.soiledStock}
                    </strong>
                  </div>
                </div>
                <span className="font-mono text-muted-foreground">{l.sku}</span>
              </div>
            ))}
          </div>
          <div className="pt-3 border-t border-border flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-medium text-muted-foreground hover:bg-muted"
            >
              Close
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={onProcess}
              className="px-4 py-2 rounded-lg font-semibold bg-[#1a68ff] text-white hover:bg-[#1557d6] disabled:opacity-50"
            >
              {submitting ? "Processing..." : "Return Processed Batch to Clean"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
