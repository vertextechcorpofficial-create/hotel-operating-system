"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Calendar,
  CheckSquare,
  List,
  Loader2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { AvailabilityGrid } from "./components/availability-grid";
import { CatalogLedgerTab } from "./components/catalog-ledger-tab";
import { QuickReservationPanel } from "./components/quick-reservation-panel";
import {
  AMENITY_PACKAGES,
  canActorManageCatalog,
  getPackagesForResource,
  getResourcesForPackage,
  validateSlotReservation,
} from "./lib/slot-engine";
import type {
  AmenityBooking,
  AmenityRole,
  AmenitySchedulingPayload,
  GuestBillingMode,
  ResourceCategory,
} from "./types";

type SubView = "grid" | "catalog";

export default function AmenitySchedulingModule() {
  const [data, setData] = useState<AmenitySchedulingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeRole, setActiveRole] = useState<AmenityRole>("Manager");
  const [subView, setSubView] = useState<SubView>("grid");

  const [dateFilter, setDateFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedSlot, setSelectedSlot] = useState<{
    entityId: string;
    category: ResourceCategory;
    hour: number;
  } | null>(null);

  // Quick Reservation state
  const guestInputRef = useRef<HTMLInputElement | null>(null);
  const [billingMode, setBillingMode] = useState<GuestBillingMode>("inhouse");
  const [selectedReservationId, setSelectedReservationId] = useState("");
  const [guestText, setGuestText] = useState("Room 408 — Elena Rostova");
  const [packageId, setPackageId] = useState("signature_massage");
  const [resourceId, setResourceId] = useState("RES-SPA-01");
  const [startHour, setStartHour] = useState(13);
  const [therapist1Id, setTherapist1Id] = useState("STF-TH-01");
  const [therapist2Id, setTherapist2Id] = useState("STF-TH-02");
  const [submitting, setSubmitting] = useState(false);
  const [bookingModalOpen, setBookingModalOpen] = useState(false);

  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchAmenityData = useCallback(async (showToast = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/hos/amenity-scheduling", {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: AmenitySchedulingPayload;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || "Failed to load amenity schedule.");
      }

      const payload = json.data;
      setData(payload);
      setDateFilter((prev) => prev || payload.meta.businessDate);

      if (payload.reservations.length > 0) {
        setSelectedReservationId((prev) => {
          if (prev) return prev;
          const first = payload.reservations[0];
          setGuestText(`${first.room} — ${first.guestName}`);
          return first.id;
        });
      }

      if (showToast) {
        toast.info("Amenity schedule refreshed.");
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to load amenity schedule.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAmenityData(false);
  }, [fetchAmenityData]);

  useEffect(() => {
    let active = true;
    fetch("/api/hos/app-sidebar/user-profile")
      .then((res) => (res.ok ? res.json() : null))
      .then((profile: { isAdmin?: boolean } | null) => {
        if (active && profile?.isAdmin) {
          setActiveRole("Manager");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleBillingModeChange = (mode: GuestBillingMode) => {
    setBillingMode(mode);
    if (mode === "inhouse") {
      const resObj = data?.reservations.find(
        (r) => r.id === selectedReservationId
      );
      setGuestText(
        resObj
          ? `${resObj.room} — ${resObj.guestName}`
          : "Room 408 — Elena Rostova"
      );
    } else {
      setGuestText("Walk-In Guest — Miguel Tan");
    }
  };

  const handleReservationSelect = (resId: string) => {
    setSelectedReservationId(resId);
    if (resId === "CUSTOM") {
      setGuestText("");
      guestInputRef.current?.focus();
      return;
    }
    const found = data?.reservations.find((r) => r.id === resId);
    if (found) {
      setGuestText(`${found.room} — ${found.guestName}`);
    }
  };

  const handlePackageChange = (nextPkgId: string) => {
    setPackageId(nextPkgId);
    const pkg = AMENITY_PACKAGES.find((p) => p.id === nextPkgId);
    if (pkg && data) {
      const matchingRooms = getResourcesForPackage(pkg, data.resources);
      if (
        matchingRooms.length > 0 &&
        !matchingRooms.some((r) => r.id === resourceId)
      ) {
        setResourceId(matchingRooms[0].id);
      }
    }
  };

  const handleCategoryFilterChange = (nextCat: string) => {
    setCategoryFilter(nextCat);
    setSelectedSlot(null);
    if (nextCat !== "ALL" && nextCat !== "Therapist" && data) {
      const current = data.resources.find((r) => r.id === resourceId);
      if (!current || current.category !== nextCat) {
        const firstMatch = data.resources.find(
          (r) => r.category === nextCat && r.active
        );
        if (firstMatch) {
          setResourceId(firstMatch.id);
        }
      }
    }
  };

  const handleSelectOpenSlot = (
    entityId: string,
    category: ResourceCategory,
    hour: number
  ) => {
    setSelectedSlot({ entityId, category, hour });
    setStartHour(hour);
    if (category === "Therapist") {
      setTherapist1Id(entityId);
    } else {
      setResourceId(entityId);
      const validPkgs = getPackagesForResource(entityId);
      if (validPkgs.length > 0 && !validPkgs.some((p) => p.id === packageId)) {
        setPackageId(validPkgs[0].id);
      }
    }
    setBookingModalOpen(true);
  };

  const handleResetForm = () => {
    setSelectedSlot(null);
    setPackageId("signature_massage");
    setResourceId("RES-SPA-01");
    setStartHour(13);
    setTherapist1Id("STF-TH-01");
    setTherapist2Id("STF-TH-02");
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;

    const activeDate = dateFilter || data.meta.businessDate;
    const pkg =
      AMENITY_PACKAGES.find((p) => p.id === packageId) || AMENITY_PACKAGES[0];
    const therapistIds: string[] = [];
    if (pkg.requiredTherapists >= 1 && therapist1Id) {
      therapistIds.push(therapist1Id);
    }
    if (pkg.requiredTherapists === 2 && therapist2Id) {
      therapistIds.push(therapist2Id);
    }

    const check = validateSlotReservation({
      date: activeDate,
      startHour,
      packageId,
      resourceId,
      therapistIds,
      resources: data.resources,
      bookings: data.bookings,
    });

    if (!check.valid) {
      toast.error(
        "Cannot lock slot: Resolve resource or buffer conflict first."
      );
      return;
    }

    const resMatch =
      billingMode === "inhouse"
        ? data.reservations.find((r) => r.id === selectedReservationId)
        : undefined;

    setSubmitting(true);
    try {
      const res = await fetch("/api/hos/amenity-scheduling", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: activeRole,
          date: activeDate,
          guest: guestText.trim(),
          reservationId:
            billingMode === "walkin" ? "WALK-IN" : resMatch?.id || "CUSTOM",
          numericReservationId: resMatch?.numericReservationId ?? null,
          billingMode,
          packageId,
          resourceId,
          therapistIds,
          startHour,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: AmenityBooking;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Failed to create slot reservation.");
        return;
      }

      toast.success(
        `Confirmed ${json.data.id}: Locked room, staff & ${json.data.bufferMins}m buffer.`
      );
      setSelectedSlot(null);
      setBookingModalOpen(false);
      await fetchAmenityData(false);
    } catch {
      toast.error("Network error creating slot reservation.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleResource = async (resId: string) => {
    if (!canActorManageCatalog(activeRole)) {
      toast.error(
        "Only HOS Operations Managers can activate/deactivate catalog resources."
      );
      return;
    }

    setTogglingId(resId);
    try {
      const res = await fetch("/api/hos/amenity-scheduling/resources", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: activeRole,
          resourceId: resId,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: { name: string; active: boolean };
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Failed to update resource status.");
        return;
      }

      toast.info(
        `${json.data.name} is now ${
          json.data.active
            ? "Active"
            : "Deactivated (Historical bookings preserved)"
        }.`
      );
      await fetchAmenityData(false);
    } catch {
      toast.error("Network error updating resource.");
    } finally {
      setTogglingId(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="flex min-h-[360px] items-center justify-center">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-[#1a68ff] dark:text-blue-400" />
          <span>Loading Spa, Wellness &amp; Amenity Scheduling...</span>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="max-w-xl mx-auto mt-10 p-6 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-center space-y-3">
        <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400 mx-auto" />
        <h2 className="text-sm font-bold text-red-900 dark:text-red-200">
          Unable to load Amenity Scheduling
        </h2>
        <p className="text-xs text-red-700 dark:text-red-300">{error}</p>
        <button
          type="button"
          onClick={() => void fetchAmenityData(false)}
          className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const activeDate = dateFilter || data.meta.businessDate;
  const activeDayBookings = data.bookings.filter((b) => b.date === activeDate);
  const activeQueueCount = activeDayBookings.filter(
    (b) =>
      b.status === "Reserved" ||
      b.status === "Checked In" ||
      b.status === "In Session"
  ).length;

  return (
    <div className="max-w-[1440px] w-full mx-auto px-2 sm:px-4 py-2 space-y-6">
      {/* Page Title & Metadata Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-100 dark:border-blue-900 text-[#1a68ff] dark:text-blue-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
              Spa, Wellness &amp; Amenity Slot Booking
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Reserve capacity-limited spa therapists, massage suites, cabanas,
            tennis courts, and KTV rooms with atomic locking, sanitization
            buffers, and automated folio billing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-center shrink-0 whitespace-nowrap">
          <div className="inline-flex items-center bg-muted p-1 rounded-xl border border-border">
            <button
              type="button"
              onClick={() => setSubView("grid")}
              className={`px-3.5 py-1.5 rounded-lg text-xs transition flex items-center gap-1.5 cursor-pointer ${
                subView === "grid"
                  ? "font-semibold bg-card text-foreground shadow-2xs"
                  : "font-medium text-muted-foreground hover:text-foreground"
              }`}
            >
              <Calendar
                className={`w-3.5 h-3.5 ${
                  subView === "grid" ? "text-[#1a68ff] dark:text-blue-400" : ""
                }`}
              />
              Resource &amp; Therapist Grid
            </button>
            <button
              type="button"
              onClick={() => setSubView("catalog")}
              className={`px-3.5 py-1.5 rounded-lg text-xs transition flex items-center gap-1.5 cursor-pointer ${
                subView === "catalog"
                  ? "font-semibold bg-card text-foreground shadow-2xs"
                  : "font-medium text-muted-foreground hover:text-foreground"
              }`}
            >
              <List
                className={`w-3.5 h-3.5 ${
                  subView === "catalog" ? "text-[#1a68ff] dark:text-blue-400" : ""
                }`}
              />
              Catalog &amp; Folio Ledger ({data.folioPostings.length})
            </button>
          </div>
          <Link
            href="/hos/amenity-checkin"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground shadow-2xs transition"
          >
            <CheckSquare className="w-3.5 h-3.5 text-[#1a68ff] dark:text-blue-400" />
            Amenity Check-In / Out ({activeQueueCount})
          </Link>
        </div>
      </div>

      {/* Full-Width Workspace */}
      <div className="space-y-5">
        {subView === "grid" ? (
          <AvailabilityGrid
            dateFilter={activeDate}
            categoryFilter={categoryFilter}
            statusFilter={statusFilter}
            resources={data.resources}
            bookings={data.bookings}
            selectedSlot={selectedSlot}
            onDateFilterChange={setDateFilter}
            onCategoryFilterChange={handleCategoryFilterChange}
            onStatusFilterChange={setStatusFilter}
            onFocusQuickBooking={() => setBookingModalOpen(true)}
            onSelectOpenSlot={handleSelectOpenSlot}
          />
        ) : (
          <CatalogLedgerTab
            resources={data.resources}
            folioPostings={data.folioPostings}
            activeRole={activeRole}
            togglingId={togglingId}
            onToggleResource={(id) => void handleToggleResource(id)}
          />
        )}
      </div>

      {bookingModalOpen ? (
        <QuickReservationPanel
          guestInputRef={guestInputRef}
          dateFilter={activeDate}
          categoryFilter={categoryFilter}
          isResourceLocked={
            Boolean(selectedSlot) && selectedSlot?.category !== "Therapist"
          }
          resources={data.resources}
          bookings={data.bookings}
          reservations={data.reservations}
          activeRole={activeRole}
          billingMode={billingMode}
          selectedReservationId={selectedReservationId}
          guestText={guestText}
          packageId={packageId}
          resourceId={resourceId}
          startHour={startHour}
          therapist1Id={therapist1Id}
          therapist2Id={therapist2Id}
          submitting={submitting}
          onClose={() => setBookingModalOpen(false)}
          onBillingModeChange={handleBillingModeChange}
          onReservationSelect={handleReservationSelect}
          onGuestTextChange={setGuestText}
          onPackageChange={handlePackageChange}
          onResourceChange={setResourceId}
          onUnlockResource={() => setSelectedSlot(null)}
          onStartHourChange={setStartHour}
          onTherapist1Change={setTherapist1Id}
          onTherapist2Change={setTherapist2Id}
          onReset={handleResetForm}
          onSubmit={handleSubmitBooking}
        />
      ) : null}
    </div>
  );
}
