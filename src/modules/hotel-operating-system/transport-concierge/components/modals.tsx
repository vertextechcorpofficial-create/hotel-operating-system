"use client";

import { useState } from "react";
import { X } from "lucide-react";
import {
  checkResourceConflicts,
  DEFAULT_SERVICE_RATES,
} from "../lib/dispatch-engine";
import type {
  BookingStatus,
  DriverRoster,
  FlightStatus,
  ReservationSource,
  ServiceType,
  TransportBooking,
  TransportRole,
  VehicleMaster,
} from "../types";

export interface BookingFormPayload {
  reservationId: string;
  numericReservationId: number | null;
  guestName: string;
  room: string;
  folioId: string | null;
  serviceType: ServiceType;
  flightNo: string;
  flightStatus: FlightStatus;
  date: string;
  pickupTime: string;
  durationMins: number;
  pax: number;
  pickupLocation: string;
  dropoffLocation: string;
  vehicleId: string;
  driverId: string;
  rate: number;
  editReason?: string;
}

interface BookingModalProps {
  open: boolean;
  editingBooking: TransportBooking | null;
  defaultDate: string;
  reservations: ReservationSource[];
  vehicles: VehicleMaster[];
  drivers: DriverRoster[];
  bookings: TransportBooking[];
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: BookingFormPayload) => Promise<string | null>;
}

export function BookingModal({
  open,
  editingBooking,
  defaultDate,
  reservations,
  vehicles,
  drivers,
  bookings,
  submitting,
  onClose,
  onSubmit,
}: BookingModalProps) {
  const [reservationId, setReservationId] = useState(
    editingBooking?.reservationId || ""
  );
  const [guestName, setGuestName] = useState(
    editingBooking?.guestName ?? ""
  );
  const [serviceType, setServiceType] = useState<ServiceType>(
    editingBooking?.serviceType || "Airport Pickup"
  );
  const [flightNo, setFlightNo] = useState(
    editingBooking
      ? editingBooking.flightNo === "N/A"
        ? ""
        : editingBooking.flightNo
      : ""
  );
  const [flightStatus, setFlightStatus] = useState<FlightStatus>(
    editingBooking?.flightStatus || "On Time"
  );
  const [date, setDate] = useState(editingBooking?.date || defaultDate);
  const [pickupTime, setPickupTime] = useState(
    editingBooking?.pickupTime || "13:00"
  );
  const [durationMins, setDurationMins] = useState<number | "">(
    editingBooking?.durationMins ?? 60
  );
  const [pax, setPax] = useState<number | "">(editingBooking?.pax ?? 2);
  const [pickupLocation, setPickupLocation] = useState(
    editingBooking?.pickupLocation || ""
  );
  const [dropoffLocation, setDropoffLocation] = useState(
    editingBooking?.dropoffLocation || ""
  );
  const [vehicleId, setVehicleId] = useState(editingBooking?.vehicleId || "");
  const [driverId, setDriverId] = useState(editingBooking?.driverId || "");
  const initialRate = editingBooking?.rate ?? DEFAULT_SERVICE_RATES["Airport Pickup"];
  const [rate, setRate] = useState(initialRate);
  const [rateInput, setRateInput] = useState(String(initialRate));
  const [rateError, setRateError] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  const [editReason, setEditReason] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  if (!open) return null;

  const selectedRes = reservations.find((r) => r.id === reservationId);
  const activeReservations = reservations.filter(
    (r) =>
      r.id === "WALK-IN" ||
      r.id === reservationId ||
      !["cancelled", "canceled", "checked-out", "checked out"].includes(
        r.status.toLowerCase()
      )
  );
  const safePax = typeof pax === "number" && pax > 0 ? pax : 1;
  const safeDuration =
    typeof durationMins === "number" && durationMins > 0 ? durationMins : 60;
  const eligibleVehicles = vehicles
    .filter((v) => v.active && v.capacity >= safePax)
    .sort((a, b) => a.capacity - b.capacity);

  const handlePaxChange = (rawInput: string) => {
    const raw = rawInput.replace(/\D/g, "").slice(0, 2);
    if (raw === "") {
      setPax("");
      return;
    }
    const nextPax = Math.min(15, Number(raw));
    setPax(nextPax);
    if (nextPax < 1) return;

    const fitting = vehicles
      .filter((v) => v.active && v.capacity >= nextPax)
      .sort((a, b) => a.capacity - b.capacity);
    const currentStillFits = fitting.some((v) => v.id === vehicleId);
    if (!currentStillFits || !vehicleId) {
      const bestAvailable = fitting.find((v) =>
        checkResourceConflicts({
          excludeBookingId: editingBooking?.id || null,
          date,
          pickupTime,
          durationMins: safeDuration,
          vehicleId: v.id,
          pax: nextPax,
          bookings,
          vehicles,
          drivers,
        }).valid
      );
      setVehicleId((bestAvailable ?? fitting[0])?.id || "");
    }
  };

  const handleReservationChange = (newResId: string) => {
    setReservationId(newResId);
    if (!newResId) {
      setGuestName("");
      return;
    }
    const found = reservations.find((r) => r.id === newResId);
    if (found) {
      setGuestName(found.id === "WALK-IN" ? "" : found.guestName);
    }
  };

  const handleServiceTypeChange = (nextType: ServiceType) => {
    setServiceType(nextType);
    if (!editingBooking) {
      const nextRate = DEFAULT_SERVICE_RATES[nextType] ?? 2500;
      setRate(nextRate);
      setRateInput(String(nextRate));
      setRateError(null);
    }
  };

  const handleRateChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "");
    const stripped = digits.replace(/^0+(?=\d)/, "");
    const capped = stripped.slice(0, 6);
    setRateInput(capped);

    if (capped === "") {
      setRate(0);
      setRateError("Transfer rate is required.");
      return;
    }

    const parsed = Number(capped);
    setRate(parsed);
    if (parsed > 500000) {
      setRateError("Maximum transfer rate is ₱500,000.");
    } else {
      setRateError(null);
    }
  };

  const maxAllowedDate = `${Number(defaultDate.slice(0, 4)) + 2}${defaultDate.slice(4)}`;
  const hasSpamRepeat = (val: string) => /(.)\1{5,}/.test(val);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setDateError(null);

    if (!reservationId) {
      setValidationError("Please select a Reservation or Walk-In Guest source.");
      return;
    }

    const trimmedGuest = guestName.trim();
    if (
      trimmedGuest.length < 2 ||
      !/[A-Za-z]{2,}/.test(trimmedGuest) ||
      /\d/.test(trimmedGuest) ||
      hasSpamRepeat(trimmedGuest)
    ) {
      setValidationError(
        "Guest Full Name must be 2–80 letters without digits or repeated spam characters."
      );
      return;
    }

    const trimmedFlight = flightNo.trim();
    if (
      trimmedFlight &&
      trimmedFlight.toUpperCase() !== "N/A" &&
      !/^[A-Za-z0-9]{2,3}\s?-?\d{1,4}$/.test(trimmedFlight)
    ) {
      setValidationError("Flight Number must match airline format (e.g. PR 103).");
      return;
    }

    if (!date) {
      setDateError("Pickup date is required.");
      setValidationError("Pickup date is required.");
      return;
    }
    if (!editingBooking && date < defaultDate) {
      setDateError("Pickup date cannot be in the past.");
      setValidationError("Pickup date cannot be in the past.");
      return;
    }
    if (date > maxAllowedDate) {
      setDateError(`Pickup date cannot be later than ${maxAllowedDate}.`);
      setValidationError(`Pickup date cannot be later than ${maxAllowedDate}.`);
      return;
    }

    const trimmedPickup = pickupLocation.trim();
    const trimmedDropoff = dropoffLocation.trim();
    if (
      trimmedPickup.length < 3 ||
      trimmedPickup.length > 200 ||
      !/[A-Za-z]{2,}/.test(trimmedPickup) ||
      hasSpamRepeat(trimmedPickup)
    ) {
      setValidationError(
        "Pickup location must be 3–200 characters with meaningful text."
      );
      return;
    }
    if (
      trimmedDropoff.length < 3 ||
      trimmedDropoff.length > 200 ||
      !/[A-Za-z]{2,}/.test(trimmedDropoff) ||
      hasSpamRepeat(trimmedDropoff)
    ) {
      setValidationError(
        "Drop-off location must be 3–200 characters with meaningful text."
      );
      return;
    }

    if (rateInput === "" || Number.isNaN(rate) || rate < 0 || rate > 500000) {
      setRateError("Enter a valid transfer rate between ₱0 and ₱500,000.");
      setValidationError("Transfer rate must be between ₱0 and ₱500,000.");
      return;
    }

    const numericDuration = Number(durationMins);
    const numericPax = Number(pax);
    if (durationMins === "" || Number.isNaN(numericDuration) || numericDuration < 15 || numericDuration > 720) {
      setValidationError("Duration must be between 15 and 720 minutes.");
      return;
    }
    if (pax === "" || Number.isNaN(numericPax) || numericPax < 1 || numericPax > 15) {
      setValidationError("Passengers must be between 1 and 15.");
      return;
    }

    const clientCheck = checkResourceConflicts({
      excludeBookingId: editingBooking?.id || null,
      date,
      pickupTime,
      durationMins: numericDuration,
      vehicleId: vehicleId || undefined,
      driverId: driverId || undefined,
      pax: numericPax,
      bookings,
      vehicles,
      drivers,
    });

    if (!clientCheck.valid) {
      setValidationError(clientCheck.message || "Dispatch conflict detected.");
      return;
    }

    if (editingBooking && !editReason.trim()) {
      setValidationError("Please provide a Schedule Change Reason.");
      return;
    }

    const err = await onSubmit({
      reservationId,
      numericReservationId: selectedRes?.numericReservationId ?? null,
      guestName: guestName.trim(),
      room: selectedRes ? selectedRes.room : "N/A",
      folioId: selectedRes?.folioId ?? null,
      serviceType,
      flightNo: flightNo.trim().toUpperCase() || "N/A",
      flightStatus,
      date,
      pickupTime,
      durationMins: numericDuration,
      pax: numericPax,
      pickupLocation: pickupLocation.trim(),
      dropoffLocation: dropoffLocation.trim(),
      vehicleId,
      driverId,
      rate,
      editReason: editReason.trim() || undefined,
    });

    if (err) {
      setValidationError(err);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xl max-w-2xl w-full overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-foreground">
              {editingBooking
                ? `Edit / Reschedule ${editingBooking.id}`
                : "New Transport Dispatch Booking"}
            </h2>
            <p className="text-xs text-muted-foreground">
              Enforces reservation folio linkage, vehicle capacity, and 30-min
              turnaround buffer.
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
          {validationError ? (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 space-y-1">
              <div className="font-bold">Dispatch Conflict / Validation Error</div>
              <p>{validationError}</p>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Reservation / Guest Source <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <select
                required
                value={reservationId}
                onChange={(e) => handleReservationChange(e.target.value)}
                className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a73e8] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              >
                <option value="">-- Select Reservation or Walk-In --</option>
                {activeReservations.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id} • {r.guestName} ({r.room}) [{r.status}]
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Guest Full Name <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                readOnly={Boolean(selectedRes && selectedRes.id !== "WALK-IN")}
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder={
                  selectedRes && selectedRes.id !== "WALK-IN"
                    ? "Auto-filled from reservation"
                    : "Enter walk-in guest name"
                }
                className={`w-full rounded-lg border border-border px-3 py-2 text-xs focus:outline-none focus:border-[#1a73e8] ${
                  selectedRes && selectedRes.id !== "WALK-IN"
                    ? "bg-muted/60 text-foreground cursor-default"
                    : "bg-background text-foreground"
                }`}
              />
            </div>
          </div>

          <div className="p-3 rounded-lg bg-muted/50 border border-border flex flex-wrap items-center justify-between gap-2">
            {!selectedRes ? (
              <span className="text-muted-foreground">
                Select a reservation or Walk-In Guest profile.
              </span>
            ) : selectedRes.id === "WALK-IN" ? (
              <>
                <span className="text-muted-foreground">
                  Walk-in guest: routes payment to Immediate Settlement instead of
                  room folio.
                </span>
                <span className="px-2 py-0.5 rounded font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800">
                  Immediate Settlement
                </span>
              </>
            ) : selectedRes.folioId ? (
              <>
                <span className="text-muted-foreground">
                  {selectedRes.room} • Stay: {selectedRes.arrival} to{" "}
                  {selectedRes.departure} • Active Folio: {selectedRes.folioId}
                </span>
                <span className="px-2 py-0.5 rounded font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Folio Eligible ({selectedRes.folioId})
                </span>
              </>
            ) : (
              <>
                <span className="text-muted-foreground">
                  Reservation {selectedRes.id} is {selectedRes.status}. No active
                  folio available.
                </span>
                <span className="px-2 py-0.5 rounded font-semibold bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900">
                  No Active Folio
                </span>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Service Type <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <select
                value={serviceType}
                onChange={(e) =>
                  handleServiceTypeChange(e.target.value as ServiceType)
                }
                className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a73e8] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              >
                <option value="Airport Pickup">Airport Pickup</option>
                <option value="Airport Drop-off">Airport Drop-off</option>
                <option value="Chauffeur Charter">Chauffeur Charter</option>
                <option value="Local Tour">Local Tour</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Flight Number
              </label>
              <input
                type="text"
                maxLength={12}
                value={flightNo}
                onChange={(e) => setFlightNo(e.target.value)}
                placeholder="e.g. PR 103"
                className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs uppercase focus:outline-none focus:border-[#1a73e8]"
              />
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Flight Status
              </label>
              <select
                value={flightStatus}
                onChange={(e) =>
                  setFlightStatus(e.target.value as FlightStatus)
                }
                className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a73e8] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              >
                <option value="On Time">On Time</option>
                <option value="Delayed (+45m)">Delayed (+45m)</option>
                <option value="Diverted">Diverted</option>
                <option value="Landed">Landed</option>
                <option value="N/A (Local)">N/A (Local)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Pickup Date <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                type="date"
                required
                min={editingBooking ? undefined : defaultDate}
                max={maxAllowedDate}
                value={date}
                onChange={(e) => {
                  const val = e.target.value;
                  setDate(val);
                  if (!editingBooking && val && val < defaultDate) {
                    setDateError("Pickup date cannot be in the past.");
                  } else if (val && val > maxAllowedDate) {
                    setDateError(`Pickup date cannot be later than ${maxAllowedDate}.`);
                  } else {
                    setDateError(null);
                  }
                }}
                className={`w-full rounded-lg border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a73e8] dark:[color-scheme:dark] dark:[&>option]:bg-card dark:[&>option]:text-foreground ${
                  dateError ? "border-red-500 dark:border-red-500" : "border-border"
                }`}
              />
              {dateError ? (
                <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                  {dateError}
                </p>
              ) : null}
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Pickup Time <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                type="time"
                required
                value={pickupTime}
                onChange={(e) => setPickupTime(e.target.value)}
                className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a73e8] dark:[color-scheme:dark] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              />
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Duration (Mins) <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                type="number"
                required
                min={15}
                max={720}
                step={15}
                value={durationMins}
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, "").slice(0, 3);
                  setDurationMins(raw === "" ? "" : Number(raw));
                }}
                className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a73e8] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-semibold text-foreground">
                  Pickup Location <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <span className="text-[10px] text-muted-foreground tabular-nums">
                  {pickupLocation.length}/200
                </span>
              </div>
              <input
                type="text"
                required
                maxLength={200}
                value={pickupLocation}
                onChange={(e) => setPickupLocation(e.target.value)}
                placeholder="e.g. NAIA Terminal 1 VIP Bay"
                className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a73e8] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-semibold text-foreground">
                  Drop-off Location <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <span className="text-[10px] text-muted-foreground tabular-nums">
                  {dropoffLocation.length}/200
                </span>
              </div>
              <input
                type="text"
                required
                maxLength={200}
                value={dropoffLocation}
                onChange={(e) => setDropoffLocation(e.target.value)}
                placeholder="e.g. Hotel Main Lobby"
                className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a73e8] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-blue-50/50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/60 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-foreground">
                Vehicle &amp; Chauffeur Assignment
              </span>
              <span className="text-[11px] text-[#1a73e8] dark:text-blue-400 font-medium">
                Checks overlap + 30m turnaround
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              <div className="sm:col-span-1">
                <label className="block font-semibold text-foreground mb-1">
                  Passengers <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={15}
                  value={pax}
                  onChange={(e) => handlePaxChange(e.target.value)}
                  onBlur={() => {
                    if (pax === "" || pax < 1) handlePaxChange("1");
                  }}
                  className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs tabular-nums focus:outline-none focus:border-[#1a73e8]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-foreground mb-1">
                  Vehicle
                </label>
                <select
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a73e8] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                >
                  <option value="">-- Assign Later (Requested) --</option>
                  {eligibleVehicles.map((v) => {
                    const check = checkResourceConflicts({
                      excludeBookingId: editingBooking?.id || null,
                      date,
                      pickupTime,
                      durationMins: safeDuration,
                      vehicleId: v.id,
                      pax: safePax,
                      bookings,
                      vehicles,
                      drivers,
                    });
                    const tag = !check.valid ? " [CONFLICT]" : "";

                    return (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.plate}) • Max {v.capacity} pax{tag}
                      </option>
                    );
                  })}
                </select>
                {eligibleVehicles.length === 0 ? (
                  <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                    No active vehicle fits {safePax} passengers.
                  </p>
                ) : null}
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-foreground mb-1">
                  Chauffeur
                </label>
                <select
                  value={driverId}
                  onChange={(e) => setDriverId(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 text-xs focus:outline-none focus:border-[#1a73e8] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                >
                  <option value="">-- Assign Later --</option>
                  {drivers.map((d) => {
                    const check = checkResourceConflicts({
                      excludeBookingId: editingBooking?.id || null,
                      date,
                      pickupTime,
                      durationMins: Number(durationMins) || 60,
                      driverId: d.id,
                      bookings,
                      vehicles,
                      drivers,
                    });
                    const tag = !d.onDuty
                      ? " [OFF-DUTY]"
                      : !check.valid
                        ? " [CONFLICT / SHIFT]"
                        : "";

                    return (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.shiftStart}-{d.shiftEnd}){tag}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Transfer Rate (PHP) <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                maxLength={6}
                value={rateInput}
                onChange={(e) => handleRateChange(e.target.value)}
                placeholder="0"
                className={`w-full rounded-lg border bg-background text-foreground px-3 py-2 text-xs font-bold focus:outline-none focus:border-[#1a73e8] tabular-nums ${
                  rateError ? "border-red-500 dark:border-red-500" : "border-border"
                }`}
              />
              {rateError ? (
                <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                  {rateError}
                </p>
              ) : (
                <p className="mt-1 text-[10px] text-muted-foreground">
                  Max ₱500,000
                </p>
              )}
            </div>
            {editingBooking ? (
              <div>
                <label className="block font-semibold text-amber-800 dark:text-amber-300 mb-1">
                  Schedule Change Reason <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="e.g. Flight PR 103 delayed +45m"
                  className="w-full rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-foreground px-3 py-2 text-xs focus:outline-none"
                />
              </div>
            ) : null}
          </div>

          <div className="pt-4 border-t border-border flex items-center justify-end gap-2">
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
              className="px-4 py-2 rounded-lg font-semibold bg-[#1a73e8] text-white hover:bg-[#1557b0] disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Save Transport Booking"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface CancelExceptionModalProps {
  open: boolean;
  bookingId: string | null;
  targetState: BookingStatus | null;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

export function CancelExceptionModal({
  open,
  bookingId,
  targetState,
  submitting,
  onClose,
  onConfirm,
}: CancelExceptionModalProps) {
  const [reason, setReason] = useState("");

  if (!open || !bookingId || !targetState) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    await onConfirm(reason.trim());
  };

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-6 py-4 border-b border-border">
          <h2 className="text-base font-bold text-foreground">
            Mark {bookingId} as {targetState}
          </h2>
          <p className="text-xs text-muted-foreground">
            Mandatory audit log reason required for post-dispatch status
            exceptions.
          </p>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-foreground mb-1">
              Audit Reason <span className="text-red-500 dark:text-red-400">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter reason for cancellation or no-show..."
              className="w-full rounded-lg border border-border bg-background text-foreground p-3 focus:outline-none focus:border-red-500"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-medium text-muted-foreground hover:bg-muted"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg font-semibold bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
            >
              {submitting ? "Logging..." : "Confirm & Log Audit"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ManifestModalProps {
  open: boolean;
  filterDate: string;
  currentRole: TransportRole;
  bookings: TransportBooking[];
  vehicles: VehicleMaster[];
  drivers: DriverRoster[];
  onClose: () => void;
}

export function ManifestModal({
  open,
  filterDate,
  currentRole,
  bookings,
  vehicles,
  drivers,
  onClose,
}: ManifestModalProps) {
  if (!open) return null;

  const list = bookings
    .filter(
      (b) => b.date === filterDate && !["Cancelled", "No-Show"].includes(b.status)
    )
    .sort((a, b) => a.pickupTime.localeCompare(b.pickupTime));

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xl max-w-4xl w-full overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between no-print">
          <div>
            <h2 className="text-base font-bold text-foreground">
              Chronological Guest Pickup Manifest
            </h2>
            <p className="text-xs text-muted-foreground">
              Dispatch sheet for Concierge Desk &amp; Chauffeurs
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-xs font-semibold text-white"
            >
              Print Manifest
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
        <div className="p-6 space-y-4">
          <div className="flex flex-wrap justify-between items-end border-b border-border pb-3">
            <div>
              <h3 className="text-sm font-bold text-foreground">
                VOS Grand Hotel — Daily Guest Pickup &amp; Transfer Manifest
              </h3>
              <p className="text-xs text-muted-foreground">
                Service Date: <strong className="text-foreground">{filterDate}</strong> • Generated by{" "}
                {currentRole}
              </p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded bg-muted text-foreground">
              Active Trips: {list.length}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-muted/60 border-b border-border text-foreground font-semibold">
                  <th className="p-2.5">Time</th>
                  <th className="p-2.5">Guest / Room</th>
                  <th className="p-2.5">Flight #</th>
                  <th className="p-2.5">Route</th>
                  <th className="p-2.5">Vehicle &amp; Driver</th>
                  <th className="p-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {list.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-muted-foreground">
                      No active transfers scheduled for {filterDate}.
                    </td>
                  </tr>
                ) : (
                  list.map((b) => {
                    const veh = vehicles.find((v) => v.id === b.vehicleId);
                    const drv = drivers.find((d) => d.id === b.driverId);
                    return (
                      <tr key={b.id}>
                        <td className="p-2.5 font-bold text-foreground">{b.pickupTime}</td>
                        <td className="p-2.5">
                          <strong className="text-foreground">{b.guestName}</strong>
                          <br />
                          <span className="text-muted-foreground">
                            {b.room} ({b.pax} pax)
                          </span>
                        </td>
                        <td className="p-2.5 font-semibold text-foreground">
                          {b.flightNo}{" "}
                          <span className="text-muted-foreground">
                            ({b.flightStatus})
                          </span>
                        </td>
                        <td className="p-2.5 text-muted-foreground">
                          {b.pickupLocation} →{" "}
                          <strong className="text-foreground">{b.dropoffLocation}</strong>
                        </td>
                        <td className="p-2.5 text-foreground">
                          {veh ? `${veh.name} (${veh.plate})` : "TBD"}
                          <br />
                          <span className="text-muted-foreground">
                            {drv ? drv.name : "Unassigned"}
                          </span>
                        </td>
                        <td className="p-2.5 font-semibold text-foreground">{b.status}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

interface FleetRosterModalProps {
  open: boolean;
  vehicles: VehicleMaster[];
  drivers: DriverRoster[];
  currentRole: TransportRole;
  togglingVehicleId: string | null;
  onClose: () => void;
  onToggleVehicle: (vehId: string) => void;
}

export function FleetRosterModal({
  open,
  vehicles,
  drivers,
  currentRole,
  togglingVehicleId,
  onClose,
  onToggleVehicle,
}: FleetRosterModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xl max-w-3xl w-full overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-foreground">
              Fleet Master Data &amp; Staff Roster Sync
            </h2>
            <p className="text-xs text-muted-foreground">
              Chauffeur Roster &amp; Fleet Registry • Admin role manages vehicle active
              status ({currentRole} active)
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

        <div className="p-6 space-y-6 max-h-[78vh] overflow-y-auto">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
              Hotel Fleet Master Registry
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {vehicles.map((v) => (
                <div
                  key={v.id}
                  className="p-3 rounded-xl border border-border flex items-center justify-between bg-muted/40"
                >
                  <div>
                    <div className="font-bold text-xs text-foreground">
                      {v.name}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {v.plate} • {v.type} • Max {v.capacity} pax
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={togglingVehicleId === v.id}
                    onClick={() => onToggleVehicle(v.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                      v.active
                        ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                        : "bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900"
                    } ${togglingVehicleId === v.id ? "opacity-50" : ""}`}
                  >
                    {v.active ? "In Service" : "Maintenance"}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
              Chauffeur Shift Roster
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {drivers.map((d) => (
                <div
                  key={d.id}
                  className="p-3 rounded-xl border border-border flex items-center justify-between bg-muted/40"
                >
                  <div>
                    <div className="font-bold text-xs text-foreground">
                      {d.name}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      License: {d.license} • Shift: {d.shiftStart}–{d.shiftEnd}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                      d.onDuty
                        ? "bg-blue-50 dark:bg-blue-950/60 text-[#1a73e8] dark:text-blue-300 border border-blue-200 dark:border-blue-800"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {d.onDuty ? "On Shift" : "Off Duty"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
