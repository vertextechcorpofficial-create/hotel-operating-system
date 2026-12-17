"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertOctagon,
  BookOpen,
  Check,
  ClipboardList,
  Info,
  Lock,
  Minus,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { POS_ROLE_EVENT } from "./components/header-role-switcher";
import { KpiRow } from "./components/kpi-row";
import { broadcastHosSync, useHosAutoSync } from "./lib/use-auto-sync";
import {
  CatalogItemModal,
  FoliosModal,
  PosReceiptModal,
  ShiftLedgerModal,
  VoidOrderModal,
} from "./components/modals";
import { OrderInspector } from "./components/order-inspector";
import {
  canManageCatalog,
  canSubmitPos,
  formatPhp,
  getNextOrderStep,
  getOrderStatusBadgeClasses,
  POS_CATEGORIES,
  SERVICE_CHARGE_RATE,
} from "./lib/pos-engine";
import type {
  CatalogItem,
  PosRole,
  PosServicesPayload,
  ServiceOrder,
  ServiceOrderStatus,
} from "./types";

interface CartLine {
  sku: string;
  name: string;
  unitPrice: number;
  qty: number;
}

const QUEUE_STATUS_FILTERS: ("Active" | "All" | ServiceOrderStatus)[] = [
  "Active",
  "All",
  "Ordered",
  "Preparing",
  "Out for Delivery",
  "Delivered to Room",
  "Cancelled",
  "Voided",
];

const SECTION_META: Record<
  "pos" | "queue" | "catalog",
  { title: string; subtitle: string }
> = {
  pos: {
    title: "Fast Post — Room Service & POS",
    subtitle:
      "Order meals, mini-bar items, spa treatments, and transfers with room-folio posting and cash drawer settlement.",
  },
  queue: {
    title: "POS Fulfillment Queue",
    subtitle:
      "Track active room-service tickets from preparation through delivery, cancellations, and folio voids.",
  },
  catalog: {
    title: "POS Service Catalog",
    subtitle:
      "Manage menu items, SKUs, categories, pricing, and availability for room service and guest amenities.",
  },
};

export default function PosServicesModule({
  initialTab = "pos",
  standalone = false,
}: {
  initialTab?: "pos" | "queue" | "catalog";
  standalone?: boolean;
} = {}) {
  const router = useRouter();
  const [data, setData] = useState<PosServicesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mutating, setMutating] = useState(false);

  const [activeRole, setActiveRole] = useState<PosRole>("Manager / Supervisor");
  const [activeTab, setActiveTab] = useState<"pos" | "queue" | "catalog">(
    initialTab
  );

  // Fast POS state
  const [posSearch, setPosSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [settlementMode, setSettlementMode] = useState<"room" | "cash">("room");
  const [selectedRoom, setSelectedRoom] = useState("304");
  const [cashWalkIn, setCashWalkIn] = useState(true);
  const [cashPaymentMode, setCashPaymentMode] = useState<
    "Cash" | "GCash" | "Card"
  >("Cash");
  const [cashGuestName, setCashGuestName] = useState("Walk-in Guest (Lobby)");
  const [cashDeliveryRoom, setCashDeliveryRoom] = useState("");
  const [deliveryNotes, setDeliveryNotes] = useState("");

  // Queue state
  const [queueSearch, setQueueSearch] = useState("");
  const [queueStatus, setQueueStatus] = useState<string>("Active");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  // Modals
  const [voidModal, setVoidModal] = useState<{
    order: ServiceOrder;
    targetAction: "Cancelled" | "Voided";
  } | null>(null);
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [editCatalogItem, setEditCatalogItem] = useState<CatalogItem | null>(
    null
  );
  const [foliosOpen, setFoliosOpen] = useState(false);
  const [shiftOpen, setShiftOpen] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<ServiceOrder | null>(null);

  useEffect(() => {
    const handler = (ev: Event) => {
      const next = (ev as CustomEvent<PosRole>).detail;
      if (next) setActiveRole(next);
    };
    window.addEventListener(POS_ROLE_EVENT, handler);
    return () => window.removeEventListener(POS_ROLE_EVENT, handler);
  }, []);

  const fetchSnapshot = useCallback(
    async (showToastMsg = false, silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await fetch("/api/hos/pos-services", { cache: "no-store" });
        const json = (await res.json()) as {
          success?: boolean;
          data?: PosServicesPayload;
          error?: string;
        };
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json.error || "Failed to load POS & Services data.");
        }
        setData(json.data);
        setSelectedOrderId((prev) => {
          if (prev && json.data!.orders.some((o) => o.id === prev)) return prev;
          return json.data!.orders[0]?.id ?? null;
        });
        setCashDeliveryRoom((prev) => {
          if (prev) return prev;
          const firstActive = json.data!.rooms.find(
            (r) => r.status !== "Checked Out"
          );
          return firstActive
            ? `Room ${firstActive.room} — ${firstActive.guest}`
            : "";
        });
        if (showToastMsg) {
          toast.info("Synced latest POS, Folio, and Shift Ledger records.");
        }
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : "Failed to load POS.");
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    void fetchSnapshot(false);
  }, [fetchSnapshot]);

  useHosAutoSync(
    ["pos"],
    () => fetchSnapshot(false, true),
    {
      paused:
        foliosOpen ||
        shiftOpen ||
        catalogModalOpen ||
        voidModal !== null ||
        receiptOrder !== null ||
        mutating,
    }
  );

  const runPostAction = async (body: Record<string, unknown>) => {
    setMutating(true);
    try {
      const res = await fetch("/api/hos/pos-services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, role: activeRole }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        message?: string;
        error?: string;
        data?: ServiceOrder;
      };
      if (!res.ok || !json.success) {
        toast.error(json.error || "Action failed.");
        return null;
      }
      toast.success(json.message || "Saved.");
      broadcastHosSync("pos");
      await fetchSnapshot(false, true);
      return json;
    } catch {
      toast.error("Network error while saving.");
      return null;
    } finally {
      setMutating(false);
    }
  };

  const runPatchOrder = async (
    orderId: string,
    body: Record<string, unknown>
  ) => {
    setMutating(true);
    try {
      const res = await fetch(
        `/api/hos/pos-services/${encodeURIComponent(orderId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, role: activeRole }),
        }
      );
      const json = (await res.json()) as {
        success?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !json.success) {
        toast.error(json.error || "Update failed.");
        return false;
      }
      toast.success(json.message || "Updated.");
      broadcastHosSync("pos");
      await fetchSnapshot(false, true);
      return true;
    } catch {
      toast.error("Network error while updating order.");
      return false;
    } finally {
      setMutating(false);
    }
  };

  // Sync live catalog prices into cart
  const syncedCart = useMemo(() => {
    if (!data) return cart;
    return cart.map((line) => {
      const live = data.catalog.find((c) => c.sku === line.sku);
      return live ? { ...line, unitPrice: live.price, name: live.name } : line;
    });
  }, [cart, data]);

  const addToCart = (item: CatalogItem) => {
    if (!item.active || (item.tracked && item.stock === 0)) return;
    setCart((prev) => {
      const existing = prev.find((c) => c.sku === item.sku);
      if (existing) {
        if (item.tracked && item.stock !== null && existing.qty >= item.stock) {
          toast.error(
            `Max available stock (${item.stock}) reached for ${item.name}.`
          );
          return prev;
        }
        return prev.map((c) =>
          c.sku === item.sku ? { ...c, qty: c.qty + 1 } : c
        );
      }
      return [
        ...prev,
        { sku: item.sku, name: item.name, unitPrice: item.price, qty: 1 },
      ];
    });
  };

  const updateCartQty = (sku: string, delta: number) => {
    const catItem = data?.catalog.find((c) => c.sku === sku);
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.sku !== sku) return c;
          const next = c.qty + delta;
          if (
            next > 0 &&
            catItem &&
            catItem.tracked &&
            catItem.stock !== null &&
            next > catItem.stock
          ) {
            toast.error(
              `Only ${catItem.stock} units of ${catItem.name} in stock.`
            );
            return c;
          }
          return { ...c, qty: next };
        })
        .filter((c) => c.qty > 0)
    );
  };

  const visibleCategories = useMemo(() => {
    const items = data?.catalog ?? [];
    const counts = new Map<string, number>();
    for (const item of items) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return POS_CATEGORIES.filter(
      (cat) => cat === "All" || (counts.get(cat) ?? 0) > 0
    ).map((cat) => ({
      category: cat,
      count: cat === "All" ? items.length : (counts.get(cat) ?? 0),
    }));
  }, [data]);

  const filteredCatalog = useMemo(() => {
    if (!data) return [];
    const q = posSearch.toLowerCase().trim();
    return data.catalog.filter((item) => {
      if (activeCategory !== "All" && item.category !== activeCategory) {
        return false;
      }
      if (
        q &&
        !`${item.name} ${item.sku} ${item.category}`.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [data, posSearch, activeCategory]);

  const filteredOrders = useMemo(() => {
    if (!data) return [];
    const q = queueSearch.toLowerCase().trim();
    return data.orders.filter((o) => {
      if (queueStatus === "Active") {
        if (!["Ordered", "Preparing", "Out for Delivery"].includes(o.status)) {
          return false;
        }
      } else if (queueStatus !== "All" && o.status !== queueStatus) {
        return false;
      }
      if (q) {
        const itemsTxt = o.items.map((i) => i.name).join(" ");
        const hay =
          `${o.id} ${o.room} ${o.guestName} ${itemsTxt} ${o.paymentMode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, queueSearch, queueStatus]);

  const selectedOrder = useMemo(
    () => data?.orders.find((o) => o.id === selectedOrderId) ?? null,
    [data, selectedOrderId]
  );

  const selectedRoomObj = useMemo(
    () => data?.rooms.find((r) => r.room === selectedRoom) ?? null,
    [data, selectedRoom]
  );

  const subtotal = syncedCart.reduce((s, c) => s + c.unitPrice * c.qty, 0);
  const serviceCharge =
    Math.round(subtotal * SERVICE_CHARGE_RATE * 100) / 100;
  const grandTotal = subtotal + serviceCharge;

  const roleBlocked = !canSubmitPos(activeRole);
  const roomBlocked =
    settlementMode === "room" && (!selectedRoomObj || !selectedRoomObj.canPost);
  const shiftClosedBlocked =
    settlementMode === "cash" && Boolean(data && !data.shiftState.isOpen);
  const submitDisabled =
    mutating ||
    syncedCart.length === 0 ||
    roleBlocked ||
    roomBlocked ||
    shiftClosedBlocked;

  const netCashDrawer =
    data?.shiftEntries.reduce((s, e) => s + e.amount, 0) ?? 0;

  return (
    <div className="max-w-[1440px] w-full mx-auto px-2 sm:px-4 py-2 space-y-5">
      {/* Upper Heading + Shift Pill + Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 no-print">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-100 dark:border-blue-900 text-[#1a68ff] dark:text-blue-400 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
              {standalone
                ? SECTION_META[initialTab].title
                : "Room Service, POS & Amenities Ordering"}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            {standalone
              ? SECTION_META[initialTab].subtitle
              : "Order meals, mini-bar items, spa treatments, and transfers with room-folio posting, cash drawer settlement, and fulfillment tracking."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {data ? (
            <button
              type="button"
              onClick={() => setShiftOpen(true)}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border transition shadow-2xs tabular-nums ${
                data.shiftState.isOpen
                  ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100"
                  : "bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-900 hover:bg-rose-100"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  data.shiftState.isOpen ? "bg-emerald-500" : "bg-rose-500"
                }`}
              />
              <span>
                {data.shiftState.isOpen
                  ? `Shift Open • ${formatPhp(netCashDrawer)}`
                  : "Shift Closed"}
              </span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setFoliosOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-card text-foreground border border-border hover:bg-muted transition shadow-2xs"
          >
            <Receipt className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Folios</span>
          </button>
          <button
            type="button"
            onClick={() => setShiftOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-card text-foreground border border-border hover:bg-muted transition shadow-2xs"
          >
            <Wallet className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Shift Ledger</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void fetchSnapshot(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-card text-foreground border border-border hover:bg-muted transition shadow-2xs"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-muted-foreground ${
                loading ? "animate-spin" : ""
              }`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Error State */}
      {error ? (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-800 dark:text-rose-200 no-print">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchSnapshot(false)}
            className="px-3 py-1.5 rounded-lg bg-card border border-border font-semibold hover:bg-muted"
          >
            Retry
          </button>
        </div>
      ) : null}

      {/* KPI Row */}
      {data ? (
        <KpiRow
          orders={data.orders}
          folioItems={data.folioItems}
          shiftEntries={data.shiftEntries}
          catalog={data.catalog}
          shiftState={data.shiftState}
          onSelectQueueTab={() =>
            standalone
              ? router.push("/hos/pos-fulfillment-queue")
              : setActiveTab("queue")
          }
          onOpenFolios={() => setFoliosOpen(true)}
          onOpenShift={() => setShiftOpen(true)}
          onSelectCatalogTab={() =>
            standalone
              ? router.push("/hos/pos-service-catalog")
              : setActiveTab("catalog")
          }
        />
      ) : null}

      {/* Main Three-Tab Workspace */}
      <section className="bg-card text-card-foreground border border-border rounded-xl shadow-2xs overflow-hidden no-print">
        {!standalone ? (
          <div className="px-5 pt-3 border-b border-border flex flex-wrap items-center justify-between gap-4">
            <nav
              className="flex space-x-6 overflow-x-auto"
              aria-label="POS Workspace Tabs"
            >
              <button
                type="button"
                onClick={() => setActiveTab("pos")}
                className={`pb-3 border-b-2 text-xs flex items-center gap-2 whitespace-nowrap shrink-0 transition ${
                  activeTab === "pos"
                    ? "border-[#1a68ff] font-semibold text-[#1a68ff] dark:text-blue-400"
                    : "border-transparent font-medium text-muted-foreground hover:text-foreground"
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Fast POS</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("queue")}
                className={`pb-3 border-b-2 text-xs flex items-center gap-2 whitespace-nowrap shrink-0 transition ${
                  activeTab === "queue"
                    ? "border-[#1a68ff] font-semibold text-[#1a68ff] dark:text-blue-400"
                    : "border-transparent font-medium text-muted-foreground hover:text-foreground"
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Fulfillment Queue</span>
                <span className="bg-blue-50 dark:bg-blue-950/60 text-[#1a68ff] dark:text-blue-300 text-[11px] px-2 py-0.5 rounded-full font-semibold tabular-nums whitespace-nowrap shrink-0">
                  {data?.orders.filter((o) =>
                    ["Ordered", "Preparing", "Out for Delivery"].includes(
                      o.status
                    )
                  ).length ?? 0}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("catalog")}
                className={`pb-3 border-b-2 text-xs flex items-center gap-2 whitespace-nowrap shrink-0 transition ${
                  activeTab === "catalog"
                    ? "border-[#1a68ff] font-semibold text-[#1a68ff] dark:text-blue-400"
                    : "border-transparent font-medium text-muted-foreground hover:text-foreground"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Service Catalog</span>
              </button>
            </nav>

            <div className="pb-2.5 text-[11px] text-muted-foreground hidden md:flex items-center gap-2">
              <span>
                Business Date:{" "}
                <strong className="text-foreground whitespace-nowrap">
                  {new Date(`${(data?.businessDate || "2026-12-17").slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                    timeZone: "UTC",
                  })}
                </strong>
              </span>
              <span>•</span>
              <span>10% Service Charge Applied</span>
            </div>
          </div>
        ) : null}

        {loading && !data ? (
          <div className="p-12 text-center space-y-3">
            <div className="inline-block w-7 h-7 border-2 border-[#1a68ff] border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-medium text-muted-foreground">
              Loading Service Catalog, Guest Folios, and Shift Ledger...
            </p>
          </div>
        ) : activeTab === "pos" ? (
          <div className="p-5">
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* Left 7/12: Catalog Tiles */}
              <div className="xl:col-span-7 space-y-4">
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={posSearch}
                      onChange={(e) => setPosSearch(e.target.value)}
                      placeholder="Search menu items, mini-bar, spa, laundry, airport transfers..."
                      className="w-full pl-9 pr-3 py-2 text-xs bg-background border border-border rounded-lg text-foreground focus:outline-none focus:border-[#1a68ff]"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {visibleCategories.map(({ category: cat, count }) => {
                      const isAct = cat === activeCategory;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setActiveCategory(cat)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium border whitespace-nowrap shrink-0 transition cursor-pointer ${
                            isAct
                              ? "bg-[#1a68ff] text-white border-[#1a68ff]"
                              : "bg-card text-muted-foreground border-border hover:bg-muted hover:text-foreground"
                          }`}
                        >
                          {cat} ({count})
                        </button>
                      );
                    })}
                  </div>
                </div>

                {filteredCatalog.length === 0 ? (
                  <div className="p-10 text-center border border-dashed border-border rounded-xl">
                    <p className="text-xs font-medium text-muted-foreground">
                      No catalog items match your search or category filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setPosSearch("");
                        setActiveCategory("All");
                      }}
                      className="mt-2 px-3 py-1.5 text-xs font-medium text-[#1a68ff] dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 rounded-lg hover:bg-blue-100"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
                    {filteredCatalog.map((item) => {
                      const isOos = item.tracked && item.stock === 0;
                      const isDisabled = !item.active || isOos;
                      const qtyInCart =
                        syncedCart.find((c) => c.sku === item.sku)?.qty ?? 0;

                      return (
                        <div
                          key={item.sku}
                          className={`h-full border rounded-xl p-3.5 flex flex-col justify-between gap-3 transition ${
                            isDisabled
                              ? "bg-muted/40 border-border opacity-60"
                              : "bg-card border-border hover:border-[#1a68ff] hover:shadow-xs"
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                {item.category}
                              </span>
                              {!item.active ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-muted text-muted-foreground whitespace-nowrap">
                                  Inactive
                                </span>
                              ) : isOos ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 whitespace-nowrap">
                                  Out of Stock
                                </span>
                              ) : item.tracked ? (
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${
                                    (item.stock ?? 0) <= 5
                                      ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                                      : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                                  }`}
                                >
                                  Stock: {item.stock}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-[#1a68ff] dark:text-blue-300 whitespace-nowrap">
                                  Service
                                </span>
                              )}
                            </div>
                            <h3 className="text-xs font-bold text-foreground mt-1">
                              {item.name}
                            </h3>
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {item.sku}
                            </span>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-border">
                            <span className="text-sm font-bold text-foreground tabular-nums">
                              {formatPhp(item.price)}
                            </span>
                            <button
                              type="button"
                              disabled={isDisabled}
                              onClick={() => addToCart(item)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                                isDisabled
                                  ? "bg-muted text-muted-foreground cursor-not-allowed"
                                  : "bg-[#1a68ff] text-white hover:bg-[#1557d6]"
                              }`}
                            >
                              <Plus className="w-3 h-3" />
                              <span>
                                {qtyInCart > 0 ? `Add (${qtyInCart})` : "Add"}
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right 5/12: Live Order Ticket */}
              <div className="xl:col-span-5 bg-muted/30 border border-border rounded-xl p-4 space-y-4 xl:sticky xl:top-20">
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <div className="flex items-center gap-2">
                    <ShoppingCart className="w-4 h-4 text-[#1a68ff] dark:text-blue-400" />
                    <h2 className="text-sm font-bold text-foreground">
                      Live Order Ticket
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCart([]);
                      setDeliveryNotes("");
                    }}
                    className="text-[11px] font-medium text-muted-foreground hover:text-rose-600 transition"
                  >
                    Clear Cart
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1 p-1 bg-muted rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setSettlementMode("room")}
                    className={`py-1.5 px-2 rounded-md transition ${
                      settlementMode === "room"
                        ? "font-semibold bg-card text-[#1a68ff] dark:text-blue-400 shadow-2xs"
                        : "font-medium text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Charge to Room
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettlementMode("cash")}
                    className={`py-1.5 px-2 rounded-md transition ${
                      settlementMode === "cash"
                        ? "font-semibold bg-card text-emerald-700 dark:text-emerald-400 shadow-2xs"
                        : "font-medium text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Immediate Cash
                  </button>
                </div>

                {settlementMode === "room" ? (
                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                        Select In-House Room &amp; Folio
                      </label>
                      <select
                        value={selectedRoom}
                        onChange={(e) => setSelectedRoom(e.target.value)}
                        className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                      >
                        <option value="">
                          -- Select Room / Guest Folio --
                        </option>
                        {data?.rooms.map((r, idx) => (
                          <option
                            key={`${r.room}-${r.numericReservationId ?? r.folioId ?? idx}`}
                            value={r.room}
                          >
                            Room {r.room} — {r.guest} ({r.note})
                          </option>
                        ))}
                      </select>
                    </div>
                    {selectedRoomObj && !selectedRoomObj.canPost ? (
                      <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                        <AlertOctagon className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{selectedRoomObj.blockReason}</span>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cashWalkIn}
                          onChange={(e) => setCashWalkIn(e.target.checked)}
                          className="rounded text-[#1a68ff]"
                        />
                        <span>Walk-in Guest</span>
                      </label>
                      <select
                        value={cashPaymentMode}
                        onChange={(e) =>
                          setCashPaymentMode(
                            e.target.value as "Cash" | "GCash" | "Card"
                          )
                        }
                        className="rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                      >
                        <option value="Cash">Pay: Cash</option>
                        <option value="GCash">Pay: GCash</option>
                        <option value="Card">Pay: Card</option>
                      </select>
                    </div>
                    {cashWalkIn ? (
                      <input
                        type="text"
                        value={cashGuestName}
                        onChange={(e) => setCashGuestName(e.target.value)}
                        placeholder="Guest Name & Location (e.g., Walk-in / Poolside)"
                        className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground focus:outline-none focus:border-[#1a68ff]"
                      />
                    ) : (
                      <select
                        value={cashDeliveryRoom}
                        onChange={(e) => setCashDeliveryRoom(e.target.value)}
                        className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                      >
                        {data?.rooms
                          .filter((r) => r.status !== "Checked Out")
                          .map((r, idx) => (
                            <option
                              key={`${r.room}-${r.numericReservationId ?? r.folioId ?? idx}`}
                              value={`Room ${r.room} — ${r.guest}`}
                            >
                              Room {r.room} — {r.guest}
                            </option>
                          ))}
                      </select>
                    )}

                    {data && !data.shiftState.isOpen ? (
                      <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2">
                          <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>
                            <strong>Blocked:</strong> No open Shift Ledger for
                            logged-in cashier.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShiftOpen(true)}
                          className="underline font-semibold whitespace-nowrap"
                        >
                          Open Shift
                        </button>
                      </div>
                    ) : null}
                  </div>
                )}

                <div className="bg-card border border-border rounded-lg divide-y divide-border max-h-60 overflow-y-auto">
                  {syncedCart.length === 0 ? (
                    <div className="p-6 text-center text-xs text-muted-foreground">
                      Cart is empty. Select items from the catalog to build an
                      order.
                    </div>
                  ) : (
                    syncedCart.map((c) => (
                      <div
                        key={c.sku}
                        className="p-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-foreground truncate">
                            {c.name}
                          </div>
                          <div className="text-[11px] text-muted-foreground tabular-nums">
                            {formatPhp(c.unitPrice)} each
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateCartQty(c.sku, -1)}
                            className="w-6 h-6 rounded border border-border bg-muted hover:bg-muted/80 flex items-center justify-center font-bold text-foreground"
                          >
                            −
                          </button>
                          <span className="w-6 text-center font-semibold tabular-nums">
                            {c.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(c.sku, 1)}
                            className="w-6 h-6 rounded border border-border bg-muted hover:bg-muted/80 flex items-center justify-center font-bold text-foreground"
                          >
                            +
                          </button>
                          <button
                            type="button"
                            title="Remove"
                            onClick={() => updateCartQty(c.sku, -999)}
                            className="p-1 text-muted-foreground hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                    Delivery / Preparation Notes
                  </label>
                  <textarea
                    rows={2}
                    value={deliveryNotes}
                    onChange={(e) => setDeliveryNotes(e.target.value)}
                    placeholder="e.g., No onions, extra ice, knock gently..."
                    className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground focus:outline-none focus:border-[#1a68ff]"
                  />
                </div>

                <div className="bg-card border border-border rounded-lg p-3 space-y-1.5 text-xs tabular-nums">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal</span>
                    <span>{formatPhp(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Service Charge (10%)</span>
                    <span>{formatPhp(serviceCharge)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-sm text-foreground pt-1.5 border-t border-border">
                    <span>Grand Total</span>
                    <span className="text-[#1a68ff] dark:text-blue-400">
                      {formatPhp(grandTotal)}
                    </span>
                  </div>
                </div>

                {roleBlocked ? (
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] flex items-center gap-2">
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Role <strong>Kitchen / Runner</strong> is read-only in
                      POS. Switch to Front Desk / F&amp;B or Manager to submit
                      orders.
                    </span>
                  </div>
                ) : null}

                <button
                  type="button"
                  disabled={submitDisabled}
                  onClick={async () => {
                    const res = await runPostAction({
                      action: "submit_order",
                      settlementType: settlementMode,
                      roomCode:
                        settlementMode === "room"
                          ? selectedRoom
                          : cashDeliveryRoom
                              .replace("Room ", "")
                              .split(" — ")[0],
                      cashPaymentMode,
                      cashWalkIn,
                      cashGuestName: cashWalkIn
                        ? cashGuestName
                        : cashDeliveryRoom,
                      notes: deliveryNotes,
                      items: syncedCart.map((c) => ({
                        sku: c.sku,
                        qty: c.qty,
                      })),
                    });
                    if (res?.data) {
                      setSelectedOrderId(res.data.id);
                      setCart([]);
                      setDeliveryNotes("");
                    }
                  }}
                  className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold bg-[#1a68ff] text-white hover:bg-[#1557d6] transition shadow-xs disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed"
                >
                  {settlementMode === "room"
                    ? "Post to Room"
                    : "Settle Cash Order"}
                </button>
              </div>
            </div>
          </div>
        ) : activeTab === "queue" ? (
          <div className="p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={queueSearch}
                  onChange={(e) => setQueueSearch(e.target.value)}
                  placeholder="Search Order ID, room, guest, or item..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-background border border-border rounded-lg text-foreground focus:outline-none focus:border-[#1a68ff]"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUEUE_STATUS_FILTERS.map((st) => {
                  const isAct = st === queueStatus;
                  const count =
                    st === "All"
                      ? data?.orders.length ?? 0
                      : st === "Active"
                      ? data?.orders.filter((o) =>
                          ["Ordered", "Preparing", "Out for Delivery"].includes(
                            o.status
                          )
                        ).length ?? 0
                      : data?.orders.filter((o) => o.status === st).length ?? 0;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setQueueStatus(st)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium border whitespace-nowrap transition ${
                        isAct
                          ? "bg-[#1a68ff] text-white border-[#1a68ff]"
                          : "bg-card text-muted-foreground border-border hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      {st} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <div className="xl:col-span-7 border border-border rounded-xl overflow-hidden bg-card">
                <div className="overflow-x-auto">
                  {filteredOrders.length === 0 ? (
                    <div className="p-10 text-center space-y-2">
                      <p className="text-xs font-medium text-muted-foreground">
                        No service orders match the selected filter.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setQueueSearch("");
                          setQueueStatus("All");
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-[#1a68ff] dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 rounded-lg hover:bg-blue-100"
                      >
                        Show All Orders
                      </button>
                    </div>
                  ) : (
                    <table className="w-full min-w-[720px] text-left border-collapse">
                      <thead>
                        <tr className="bg-muted/60 border-b border-border text-xs font-semibold text-muted-foreground whitespace-nowrap">
                          <th className="py-3 px-4">Order / Time</th>
                          <th className="py-3 px-4">Guest &amp; Target</th>
                          <th className="py-3 px-4">Settlement</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Total</th>
                          <th className="py-3 px-4 text-right">Quick Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border text-xs">
                        {filteredOrders.map((o) => {
                          const isSelected = o.id === selectedOrderId;
                          const nextStep = getNextOrderStep(o.status);
                          const quickLabel =
                            nextStep === "Preparing"
                              ? "Prepare"
                              : nextStep === "Out for Delivery"
                              ? "Dispatch"
                              : nextStep === "Delivered to Room"
                              ? "Deliver"
                              : null;
                          return (
                            <tr
                              key={o.id}
                              onClick={() => setSelectedOrderId(o.id)}
                              className={`cursor-pointer transition ${
                                isSelected
                                  ? "bg-blue-50/60 dark:bg-blue-950/30"
                                  : "hover:bg-muted/40"
                              }`}
                            >
                              <td className="py-3 px-4 align-top whitespace-nowrap">
                                <div className="font-mono font-bold text-foreground">
                                  {o.id}
                                </div>
                                <div className="text-[11px] text-muted-foreground mt-0.5">
                                  {o.createdAt.split(" ")[1]}
                                </div>
                              </td>
                              <td className="py-3 px-4 align-top">
                                <div className="font-semibold text-foreground">
                                  {o.room === "Walk-in"
                                    ? "Walk-in"
                                    : `Room ${o.room}`}
                                </div>
                                <div className="text-[11px] text-muted-foreground truncate max-w-[160px]">
                                  {o.guestName}
                                </div>
                              </td>
                              <td className="py-3 px-4 align-top whitespace-nowrap">
                                <div className="font-medium text-foreground">
                                  {o.settlementType === "room"
                                    ? "Room Charge"
                                    : "Immediate"}
                                </div>
                                <div className="font-mono text-[10px] text-muted-foreground">
                                  {o.paymentMode}
                                </div>
                              </td>
                              <td className="py-3 px-4 align-top whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${getOrderStatusBadgeClasses(
                                    o.status
                                  )}`}
                                >
                                  {o.status}
                                </span>
                                {o.reversalRef ? (
                                  <div className="font-mono text-[10px] text-rose-600 dark:text-rose-400 mt-0.5">
                                    Rev: {o.reversalRef}
                                  </div>
                                ) : null}
                              </td>
                              <td
                                className={`py-3 px-4 align-top text-right font-bold tabular-nums whitespace-nowrap ${
                                  ["Cancelled", "Voided"].includes(o.status)
                                    ? "line-through text-muted-foreground"
                                    : "text-foreground"
                                }`}
                              >
                                {formatPhp(o.total)}
                              </td>
                              <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                                {nextStep && quickLabel ? (
                                  <button
                                    type="button"
                                    disabled={mutating}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedOrderId(o.id);
                                      void runPatchOrder(o.id, {
                                        action: "advance",
                                        targetStatus: nextStep,
                                      });
                                    }}
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#1a68ff] hover:bg-[#1557d6] text-white transition disabled:opacity-50 cursor-pointer"
                                  >
                                    {quickLabel} →
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-muted-foreground">
                                    —
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              <OrderInspector
                order={selectedOrder}
                catalog={data?.catalog || []}
                activeRole={activeRole}
                mutating={mutating}
                onAdvanceStatus={(orderId, nextStep) =>
                  void runPatchOrder(orderId, {
                    action: "advance",
                    targetStatus: nextStep,
                  })
                }
                onOpenVoid={(orderId, targetAction) => {
                  const found = data?.orders.find((o) => o.id === orderId);
                  if (found) setVoidModal({ order: found, targetAction });
                }}
                onOpenReceipt={(orderId) => {
                  const found = data?.orders.find((o) => o.id === orderId);
                  if (found) setReceiptOrder(found);
                }}
              />
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            {!canManageCatalog(activeRole) ? (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  Catalog pricing and availability edits are restricted to{" "}
                  <strong>Manager / Supervisor</strong> (and{" "}
                  <strong>QA Auditor</strong> for historical pricing
                  verification).
                </span>
              </div>
            ) : null}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  Service &amp; Amenities Master Catalog
                </h2>
                <p className="text-xs text-muted-foreground">
                  Price updates apply to new POS orders only; historical order
                  pricing is preserved automatically.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  href="/hos/procurement-transfers"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-border bg-card text-foreground hover:bg-muted transition"
                >
                  <span>Restock via Transfers</span>
                </Link>
                <button
                  type="button"
                  disabled={!canManageCatalog(activeRole)}
                  onClick={() => {
                    setEditCatalogItem(null);
                    setCatalogModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#1a68ff] text-white hover:bg-[#1557d6] transition shadow-xs disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Catalog Item</span>
                </button>
              </div>
            </div>

            <div className="border border-border rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left border-collapse">
                  <thead>
                    <tr className="bg-muted/60 border-b border-border text-xs font-semibold text-muted-foreground whitespace-nowrap">
                      <th className="py-3 px-4">SKU &amp; Item Name</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4 text-right">Unit Price</th>
                      <th className="py-3 px-4 text-right">
                        Inventory / Type
                      </th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-xs">
                    {data?.catalog.map((item) => {
                      const isLow =
                        item.tracked &&
                        (item.stock ?? 0) > 0 &&
                        (item.stock ?? 0) <= 5;
                      const isOos = item.tracked && item.stock === 0;
                      const allowed = canManageCatalog(activeRole);

                      return (
                        <tr key={item.sku} className="hover:bg-muted/40">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-foreground">
                              {item.name}
                            </div>
                            <div className="font-mono text-[11px] text-muted-foreground">
                              {item.sku}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-muted-foreground whitespace-nowrap">
                            {item.category}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-foreground tabular-nums whitespace-nowrap">
                            {formatPhp(item.price)}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                            {!item.tracked ? (
                              <span className="text-[#1a68ff] dark:text-blue-400 font-medium">
                                Service
                              </span>
                            ) : isOos ? (
                              <span className="px-2 py-0.5 rounded-full whitespace-nowrap bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-semibold border border-rose-200 dark:border-rose-800">
                                0 (Out of Stock)
                              </span>
                            ) : isLow ? (
                              <span className="px-2 py-0.5 rounded-full whitespace-nowrap bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold border border-amber-200 dark:border-amber-800">
                                {item.stock} (Low)
                              </span>
                            ) : (
                              <span className="font-semibold text-foreground">
                                {item.stock} units
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {item.active ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full whitespace-nowrap text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                Active
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full whitespace-nowrap text-[11px] font-semibold bg-muted text-muted-foreground border border-border">
                                Inactive
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {item.tracked ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={
                                      !allowed ||
                                      mutating ||
                                      (item.stock ?? 0) <= 0
                                    }
                                    title="Decrease stock by 1"
                                    aria-label={`Decrease stock for ${item.name}`}
                                    onClick={() =>
                                      void runPostAction({
                                        action: "save_catalog_item",
                                        editSku: item.sku,
                                        name: item.name,
                                        category: item.category,
                                        price: item.price,
                                        tracked: true,
                                        stock: Math.max(
                                          0,
                                          (item.stock ?? 0) - 1
                                        ),
                                        active: item.active,
                                      })
                                    }
                                    className="p-1.5 rounded-md border border-border text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!allowed || mutating}
                                    title="Increase stock by 1"
                                    aria-label={`Increase stock for ${item.name}`}
                                    onClick={() =>
                                      void runPostAction({
                                        action: "save_catalog_item",
                                        editSku: item.sku,
                                        name: item.name,
                                        category: item.category,
                                        price: item.price,
                                        tracked: true,
                                        stock: (item.stock ?? 0) + 1,
                                        active: item.active,
                                      })
                                    }
                                    className="p-1.5 rounded-md border border-border text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : null}
                              <button
                                type="button"
                                disabled={!allowed || mutating}
                                title="Edit Price / Stock"
                                aria-label={`Edit ${item.name}`}
                                onClick={() => {
                                  setEditCatalogItem(item);
                                  setCatalogModalOpen(true);
                                }}
                                className="p-1.5 rounded-md border border-border text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={!allowed || mutating}
                                title={
                                  item.active ? "Deactivate" : "Activate"
                                }
                                aria-label={`${item.active ? "Deactivate" : "Activate"} ${item.name}`}
                                onClick={() =>
                                  void runPostAction({
                                    action: "toggle_catalog_active",
                                    sku: item.sku,
                                  })
                                }
                                className={`p-1.5 rounded-md border disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
                                  item.active
                                    ? "border-border text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                    : "border-border text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                }`}
                              >
                                {item.active ? (
                                  <X className="w-3.5 h-3.5" />
                                ) : (
                                  <Check className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Modals */}
      <VoidOrderModal
        key={voidModal?.order.id || "void"}
        order={voidModal?.order ?? null}
        targetAction={voidModal?.targetAction ?? "Voided"}
        submitting={mutating}
        onClose={() => setVoidModal(null)}
        onConfirm={async (orderId, reason) => {
          const ok = await runPatchOrder(orderId, {
            action: "cancel_or_void",
            targetAction: voidModal?.targetAction ?? "Voided",
            reason,
          });
          if (ok) setVoidModal(null);
        }}
      />

      <CatalogItemModal
        key={editCatalogItem?.sku || (catalogModalOpen ? "new" : "closed")}
        open={catalogModalOpen}
        editItem={editCatalogItem}
        submitting={mutating}
        onClose={() => setCatalogModalOpen(false)}
        onSave={async (payload) => {
          const res = await runPostAction({
            action: "save_catalog_item",
            ...payload,
          });
          if (res) setCatalogModalOpen(false);
        }}
      />

      <FoliosModal
        open={foliosOpen}
        rooms={data?.rooms || []}
        folioItems={data?.folioItems || []}
        onClose={() => setFoliosOpen(false)}
      />

      {data ? (
        <ShiftLedgerModal
          open={shiftOpen}
          shiftState={data.shiftState}
          shiftEntries={data.shiftEntries}
          submitting={mutating}
          onClose={() => setShiftOpen(false)}
          onToggleShift={() => void runPostAction({ action: "toggle_shift" })}
        />
      ) : null}

      <PosReceiptModal
        order={receiptOrder}
        onClose={() => setReceiptOrder(null)}
      />
    </div>
  );
}
