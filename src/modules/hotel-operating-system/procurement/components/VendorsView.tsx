"use client";

import { useMemo, useState } from "react";
import {
  Ban,
  Building2,
  CheckCircle2,
  Mail,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import type { VendorCategory, VendorRecord } from "../types";
import { formatPhp } from "../lib/procurement-engine";

interface VendorsViewProps {
  vendors: VendorRecord[];
  onCreateVendor: (payload: {
    name: string;
    tinTaxId: string;
    email: string;
    category: VendorCategory;
    paymentTerms: "Net 30" | "Net 15" | "COD";
  }) => Promise<boolean>;
  onToggleVendorStatus: (vendorId: number) => Promise<void>;
}

const CATEGORY_LABEL: Record<VendorCategory, string> = {
  linens: "Linens & Housekeeping",
  fb: "Food & Beverage",
  amenities: "Guest Amenities",
  engineering: "Engineering & Maintenance",
};

const STATUS_BADGE: Record<string, string> = {
  active:
    "bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  on_hold:
    "bg-amber-50 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  blacklisted:
    "bg-rose-50 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
};

export function VendorsView({
  vendors,
  onCreateVendor,
  onToggleVendorStatus,
}: VendorsViewProps) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState("");
  const [tinTaxId, setTinTaxId] = useState("");
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState<VendorCategory>("linens");
  const [paymentTerms, setPaymentTerms] = useState<"Net 30" | "Net 15" | "COD">(
    "Net 30"
  );

  const filteredVendors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vendors.filter((v) => {
      if (categoryFilter !== "all" && v.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.code.toLowerCase().includes(q) ||
        v.tinTaxId.toLowerCase().includes(q) ||
        v.email.toLowerCase().includes(q)
      );
    });
  }, [vendors, search, categoryFilter]);

  const activeCount = useMemo(
    () => vendors.filter((v) => v.status === "active").length,
    [vendors]
  );
  const blacklistedCount = useMemo(
    () => vendors.filter((v) => v.status === "blacklisted").length,
    [vendors]
  );
  const avgOnTime = useMemo(() => {
    if (vendors.length === 0) return 0;
    const sum = vendors.reduce((acc, v) => acc + v.onTimeRate, 0);
    return Math.round(sum / vendors.length);
  }, [vendors]);
  const totalYtdSpend = useMemo(
    () => vendors.reduce((acc, v) => acc + v.totalSpend, 0),
    [vendors]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !tinTaxId.trim() || !email.trim()) return;
    setSubmitting(true);
    const ok = await onCreateVendor({
      name: name.trim(),
      tinTaxId: tinTaxId.trim(),
      email: email.trim(),
      category,
      paymentTerms,
    });
    setSubmitting(false);
    if (ok) {
      setModalOpen(false);
      setName("");
      setTinTaxId("");
      setEmail("");
      setCategory("linens");
      setPaymentTerms("Net 30");
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card border border-border rounded-xl p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Registered Suppliers
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-foreground tabular-nums">
              {vendors.length}
            </span>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {activeCount} Active
            </span>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Avg On-Time SLA
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-foreground tabular-nums">
              {avgOnTime}%
            </span>
            <span className="text-xs font-medium text-muted-foreground">
              Target &ge; 92%
            </span>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            YTD Supplier Spend
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-foreground tabular-nums">
              {formatPhp(totalYtdSpend)}
            </span>
            <span className="text-xs font-medium text-muted-foreground">
              All Categories
            </span>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Blacklisted Vendors
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">
              {blacklistedCount}
            </span>
            <span className="text-xs font-medium text-muted-foreground">
              PO Blocked
            </span>
          </div>
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search vendor name, code, TIN, or email..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 px-3 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          >
            <option value="all">All Categories</option>
            <option value="linens">Linens &amp; Housekeeping</option>
            <option value="fb">Food &amp; Beverage</option>
            <option value="amenities">Guest Amenities</option>
            <option value="engineering">Engineering &amp; Maintenance</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Register Vendor
        </button>
      </div>

      {filteredVendors.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-10 text-center text-sm text-muted-foreground">
          No vendors match your current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredVendors.map((vendor) => {
            const slaGood = vendor.onTimeRate >= 92;
            const isBlacklisted = vendor.status === "blacklisted";
            return (
              <div
                key={vendor.id}
                className={`bg-card border rounded-xl p-5 flex flex-col justify-between gap-4 shadow-xs transition-colors ${
                  isBlacklisted
                    ? "border-rose-300 dark:border-rose-800/80 bg-rose-50/30 dark:bg-rose-950/10"
                    : "border-border"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                        <Building2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-mono text-muted-foreground">
                          {vendor.code} &middot; {vendor.paymentTerms}
                        </div>
                        <h3 className="text-sm font-semibold text-foreground truncate">
                          {vendor.name}
                        </h3>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border capitalize shrink-0 ${
                        STATUS_BADGE[vendor.status] ?? STATUS_BADGE.active
                      }`}
                    >
                      {vendor.status.replace("_", " ")}
                    </span>
                  </div>

                  <div className="text-xs text-muted-foreground space-y-1.5 pt-1">
                    <div className="flex items-center justify-between">
                      <span>Category</span>
                      <span className="font-medium text-foreground">
                        {CATEGORY_LABEL[vendor.category]}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>TIN / Tax ID</span>
                      <span className="font-mono text-foreground">
                        {vendor.tinTaxId}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>YTD Spend</span>
                      <span className="font-semibold text-foreground tabular-nums">
                        {formatPhp(vendor.totalSpend)}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-border/60 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        On-Time Delivery SLA
                      </span>
                      <span
                        className={`font-semibold tabular-nums ${
                          slaGood
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {vendor.onTimeRate}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          slaGood ? "bg-emerald-500" : "bg-amber-500"
                        }`}
                        style={{
                          width: `${Math.min(100, Math.max(0, vendor.onTimeRate))}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="pt-1 space-y-1 text-xs text-muted-foreground">
                    <div className="flex items-center gap-1.5 truncate">
                      <Mail className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{vendor.email}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {vendor.contactPerson} &middot; {vendor.phone}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                  <span className="text-[11px] text-muted-foreground">
                    {isBlacklisted
                      ? "Blocked from new PO issuance"
                      : "Eligible for Purchase Orders"}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleVendorStatus(vendor.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      isBlacklisted
                        ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
                        : "border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50"
                    }`}
                  >
                    {isBlacklisted ? (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Reinstate
                      </>
                    ) : (
                      <>
                        <Ban className="w-3.5 h-3.5" />
                        Blacklist
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-card border border-border rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-foreground">
                  Register Accredited Vendor
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-muted-foreground hover:text-foreground p-1 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Supplier Legal Name
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Pacific Hospitality Linens Inc."
                  className="w-full h-9 px-3 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    TIN / Tax ID
                  </label>
                  <input
                    type="text"
                    required
                    minLength={5}
                    value={tinTaxId}
                    onChange={(e) => setTinTaxId(e.target.value)}
                    placeholder="009-441-210-000"
                    className="w-full h-9 px-3 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Payment Terms
                  </label>
                  <select
                    value={paymentTerms}
                    onChange={(e) =>
                      setPaymentTerms(
                        e.target.value as "Net 30" | "Net 15" | "COD"
                      )
                    }
                    className="w-full h-9 px-3 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  >
                    <option value="Net 30">Net 30</option>
                    <option value="Net 15">Net 15</option>
                    <option value="COD">COD</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Supply Category
                </label>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as VendorCategory)
                  }
                  className="w-full h-9 px-3 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                >
                  <option value="linens">Linens &amp; Housekeeping</option>
                  <option value="fb">Food &amp; Beverage</option>
                  <option value="amenities">Guest Amenities</option>
                  <option value="engineering">Engineering &amp; Maintenance</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Dispatch &amp; Billing Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="orders@supplier.ph"
                  className="w-full h-9 px-3 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9 px-3.5 rounded-lg border border-border text-sm font-medium text-foreground hover:bg-muted cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
                >
                  {submitting ? "Saving..." : "Save Vendor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
