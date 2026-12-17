"use client";

import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import type { GroupBlock } from "../types";

interface CsvImportModalProps {
  group: GroupBlock;
  submitting: boolean;
  onClose: () => void;
  onImport: (
    rawCsv: string
  ) => Promise<{ validCount: number; rowErrors: string[] } | null>;
}

export function CsvImportModal({
  group,
  submitting,
  onClose,
  onImport,
}: CsvImportModalProps) {
  const [rawCsv, setRawCsv] = useState("");
  const [result, setResult] = useState<{
    validCount: number;
    rowErrors: string[];
  } | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      toast.error("Invalid file format: Please upload a valid .CSV file.");
      return;
    }
    if (file.size > 1024 * 1024) {
      toast.error(
        "File too large: CSV rooming lists are restricted to 1MB maximum."
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      setRawCsv(String(ev.target?.result || ""));
    };
    reader.readAsText(file);
  };

  const handleLoadSample = () => {
    setRawCsv(
      [
        "FirstName,LastName,Email,RoomType,RoomNumber,CheckIn,CheckOut",
        `Daniel,Reyes,daniel.reyes@vertextech.ph,Deluxe King,404,${group.arrivalDate},${group.departureDate}`,
        `Elena,Gomez,elena.gomez@vertextech.ph,Twin Executive,405,${group.arrivalDate},${group.departureDate}`,
        `Adrian,Lim,adrian.lim@vertextech.ph,Deluxe King,401,${group.arrivalDate},${group.departureDate}`,
      ].join("\n")
    );
    setResult(null);
  };

  const handleValidateAndImport = async () => {
    if (!rawCsv.trim()) {
      toast.error("Please paste CSV rows or upload a CSV file first.");
      return;
    }
    const res = await onImport(rawCsv);
    if (res) {
      setResult(res);
      if (res.rowErrors.length === 0 && res.validCount > 0) {
        onClose();
      }
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Import CSV Rooming List
            </h3>
            <p className="text-xs text-muted-foreground">
              Validates guest duplicates, stay dates, room cleanliness, and
              allotment caps without losing valid rows.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/50 p-3 rounded-xl border border-border text-xs">
            <div>
              <span className="font-semibold text-foreground">
                Expected CSV Schema:
              </span>
              <code className="text-[11px] text-muted-foreground ml-1">
                FirstName, LastName, Email, RoomType, RoomNumber, CheckIn,
                CheckOut
              </code>
            </div>
            <button
              type="button"
              onClick={handleLoadSample}
              className="text-[#1a68ff] dark:text-blue-400 hover:underline font-semibold shrink-0"
            >
              Load Test Batch (with 1 Error Row)
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Paste CSV Data or Upload .CSV File
            </label>
            <input
              type="file"
              accept=".csv"
              onChange={handleFileUpload}
              className="block w-full text-xs text-muted-foreground file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 dark:file:bg-blue-950/60 file:text-[#1a68ff] dark:file:text-blue-300 hover:file:bg-blue-100 dark:hover:file:bg-blue-900/60 mb-2"
            />
            <textarea
              rows={6}
              value={rawCsv}
              onChange={(e) => setRawCsv(e.target.value)}
              className="w-full rounded-xl border border-border bg-background p-3 font-mono text-xs text-foreground focus:outline-none focus:border-[#1a68ff]"
              placeholder="FirstName,LastName,Email,RoomType,RoomNumber,CheckIn,CheckOut"
            />
          </div>

          {result ? (
            <div className="space-y-2">
              {result.validCount > 0 ? (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 font-semibold">
                  ✓ Successfully imported {result.validCount} valid reservation(s)
                  into {group.id}.
                </div>
              ) : null}
              {result.rowErrors.length > 0 ? (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 space-y-1">
                  <div className="font-bold">
                    Row-Level Validation Errors (Halted invalid rows without
                    losing valid ones):
                  </div>
                  {result.rowErrors.map((err, idx) => (
                    <div key={`${err}-${idx}`}>• {err}</div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-border text-xs font-semibold text-foreground hover:bg-muted"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleValidateAndImport()}
            className="px-4 py-2 rounded-xl bg-[#1a68ff] hover:bg-[#1557d6] text-white text-xs font-semibold shadow-2xs disabled:opacity-50"
          >
            {submitting ? "Importing..." : "Validate & Import Valid Rows"}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface NewGroupBlockPayload {
  name: string;
  status: "Inquiry" | "Tentative Hold" | "Definite / Confirmed";
  allottedRooms: number;
  negotiatedRate: number;
  roomTypeMix: string;
  depositPaid: number;
  arrivalDate: string;
  departureDate: string;
  cutoffDate: string;
  routingRule: string;
}

interface NewGroupBlockModalProps {
  submitting: boolean;
  onClose: () => void;
  onSubmit: (
    payload: NewGroupBlockPayload
  ) => Promise<{ ok: boolean; error?: string; fieldErrors?: Record<string, string> }>;
}

export function NewGroupBlockModal({
  submitting,
  onClose,
  onSubmit,
}: NewGroupBlockModalProps) {
  const [name, setName] = useState("");
  const [status, setStatus] = useState<
    "Inquiry" | "Tentative Hold" | "Definite / Confirmed"
  >("Definite / Confirmed");
  const [allottedRooms, setAllottedRooms] = useState<number | "">(5);
  const [negotiatedRate, setNegotiatedRate] = useState<number | "">(4200);
  const [roomTypeMix, setRoomTypeMix] = useState("");
  const FALLBACK_ROOM_TYPES = [
    "Standard Room",
    "Deluxe Ocean Room",
    "Luxury Suite",
    "Private Pool Villa",
    "Deluxe King",
    "Twin Executive",
  ];
  const [availableRoomTypes, setAvailableRoomTypes] =
    useState<string[]>(FALLBACK_ROOM_TYPES);
  const [mixEntries, setMixEntries] = useState<
    { typeName: string; count: number }[]
  >([]);
  const [mixSelectedType, setMixSelectedType] = useState<string>(
    FALLBACK_ROOM_TYPES[0]
  );
  const [mixCountInput, setMixCountInput] = useState<number | "">(5);

  useEffect(() => {
    let active = true;
    fetch("/api/hos/room-type", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json) return;
        const rows = Array.isArray(json.data) ? json.data : [];
        const names: string[] = rows
          .map((r: Record<string, unknown>) =>
            typeof r.name === "string" ? r.name.trim() : ""
          )
          .filter(Boolean);
        if (names.length > 0) {
          const unique = Array.from(new Set(names));
          setAvailableRoomTypes(unique);
          setMixSelectedType((prev) =>
            unique.includes(prev) ? prev : unique[0]
          );
        }
      })
      .catch(() => {
        // Use fallback room types
      });
    return () => {
      active = false;
    };
  }, []);

  const syncMix = (next: { typeName: string; count: number }[]) => {
    setMixEntries(next);
    if (next.length > 0) {
      setRoomTypeMix(next.map((m) => `${m.count} ${m.typeName}`).join(", "));
      const total = next.reduce((s, m) => s + m.count, 0);
      setAllottedRooms(Math.min(500, total));
      clearFieldError("roomTypeMix");
      clearFieldError("allottedRooms");
    } else {
      setRoomTypeMix("");
    }
  };

  const handleAddMix = () => {
    const qty = typeof mixCountInput === "number" ? mixCountInput : 0;
    if (!mixSelectedType || qty < 1) return;
    const existing = mixEntries.find((m) => m.typeName === mixSelectedType);
    const next = existing
      ? mixEntries.map((m) =>
          m.typeName === mixSelectedType
            ? { ...m, count: Math.min(500, m.count + qty) }
            : m
        )
      : [...mixEntries, { typeName: mixSelectedType, count: Math.min(500, qty) }];
    syncMix(next);
  };

  const getOffsetDate = (days: number) => {
    const manilaNow = new Date(Date.now() + 8 * 60 * 60 * 1000 + days * 86_400_000);
    return manilaNow.toISOString().split("T")[0];
  };
  const [depositPaid, setDepositPaid] = useState<number | "">(15000);
  const [arrivalDate, setArrivalDate] = useState(() => getOffsetDate(2));
  const [departureDate, setDepartureDate] = useState(() => getOffsetDate(5));
  const [cutoffDate, setCutoffDate] = useState(() => getOffsetDate(1));
  const [routingRule, setRoutingRule] = useState(
    "Room & Tax → Master Folio | Incidentals → Individual Folio"
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    const hasSpamRepeat = (val: string) => /(.)\1{5,}/.test(val);
    const hasMeaningfulWords = (val: string) =>
      /[A-Za-z]{2,}/.test(val) && !hasSpamRepeat(val);

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      nextErrors.name = "Group name must be at least 2 characters.";
    } else if (trimmedName.length > 160) {
      nextErrors.name = "Group name cannot exceed 160 characters.";
    } else if (!hasMeaningfulWords(trimmedName)) {
      nextErrors.name =
        "Group name must include meaningful words (not only numbers or symbols).";
    }

    const roomsNum = allottedRooms === "" ? NaN : Number(allottedRooms);
    if (!Number.isInteger(roomsNum) || roomsNum < 5 || roomsNum > 500) {
      nextErrors.allottedRooms = "Allotments must be between 5 and 500 rooms.";
    }

    const rateNum = negotiatedRate === "" ? NaN : Number(negotiatedRate);
    if (!Number.isFinite(rateNum) || rateNum < 500 || rateNum > 500000) {
      nextErrors.negotiatedRate = "Rate / Night must be between ₱500 and ₱500,000.";
    }

    const trimmedMix = roomTypeMix.trim();
    if (!trimmedMix) {
      nextErrors.roomTypeMix = "Room type mix is required.";
    } else if (!hasMeaningfulWords(trimmedMix)) {
      nextErrors.roomTypeMix =
        "Room type mix must include room names (not only numbers).";
    }

    const depositNum = depositPaid === "" ? 0 : Number(depositPaid);
    if (!Number.isFinite(depositNum) || depositNum < 0 || depositNum > 200000) {
      nextErrors.depositPaid = "Deposit must be between ₱0 and ₱200,000.";
    }

    if (!arrivalDate) {
      nextErrors.arrivalDate = "Arrival date is required.";
    } else if (arrivalDate < "2025-01-01" || arrivalDate > "2028-12-31") {
      nextErrors.arrivalDate = "Arrival date must be between 2025-01-01 and 2028-12-31.";
    }
    if (!departureDate) {
      nextErrors.departureDate = "Departure date is required.";
    } else if (departureDate < "2025-01-01" || departureDate > "2028-12-31") {
      nextErrors.departureDate = "Departure date must be between 2025-01-01 and 2028-12-31.";
    } else if (arrivalDate && arrivalDate >= departureDate) {
      nextErrors.departureDate = "Departure date must be after arrival date.";
    }

    if (!cutoffDate) {
      nextErrors.cutoffDate = "Cutoff date is required.";
    } else if (cutoffDate < "2025-01-01" || cutoffDate > "2028-12-31") {
      nextErrors.cutoffDate = "Cutoff date must be between 2025-01-01 and 2028-12-31.";
    } else if (arrivalDate && cutoffDate >= arrivalDate) {
      nextErrors.cutoffDate = "Cutoff date must be before arrival date.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      toast.error(Object.values(nextErrors)[0]);
      return;
    }

    setFieldErrors({});
    const res = await onSubmit({
      name: trimmedName,
      status,
      allottedRooms: roomsNum,
      negotiatedRate: rateNum,
      roomTypeMix: roomTypeMix.trim(),
      depositPaid: depositNum,
      arrivalDate,
      departureDate,
      cutoffDate,
      routingRule,
    });
    if (!res.ok && res.fieldErrors) {
      setFieldErrors(res.fieldErrors);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <h3 className="text-base font-bold text-foreground">
            Create New Group Block
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-foreground mb-1">
              Group / Organization Name <span className="text-red-500 dark:text-red-400">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clearFieldError("name");
              }}
              placeholder="e.g. Northern Luzon Medical Summit 2026"
              className={`w-full rounded-lg border bg-background text-foreground px-3 py-2 focus:outline-none focus:border-[#1a68ff] ${
                fieldErrors.name ? "border-red-500" : "border-border"
              }`}
            />
            {fieldErrors.name ? (
              <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                {fieldErrors.name}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Initial Block State <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(
                    e.target.value as
                      | "Inquiry"
                      | "Tentative Hold"
                      | "Definite / Confirmed"
                  )
                }
                className="w-full rounded-lg border border-border bg-background text-foreground px-2.5 py-2 focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              >
                <option value="Inquiry">Inquiry</option>
                <option value="Tentative Hold">Tentative Hold</option>
                <option value="Definite / Confirmed">
                  Definite / Confirmed
                </option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Allotments (5–500) <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                type="number"
                min={5}
                max={500}
                required
                value={allottedRooms}
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, "").slice(0, 3);
                  setAllottedRooms(
                    raw === "" ? "" : Math.min(500, Number(raw))
                  );
                  clearFieldError("allottedRooms");
                }}
                className={`w-full rounded-lg border bg-background text-foreground px-3 py-2 focus:outline-none focus:border-[#1a68ff] ${
                  fieldErrors.allottedRooms ? "border-red-500" : "border-border"
                }`}
              />
              {fieldErrors.allottedRooms ? (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                  {fieldErrors.allottedRooms}
                </p>
              ) : null}
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Rate / Night (₱) <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                type="number"
                min={500}
                max={500000}
                required
                value={negotiatedRate}
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setNegotiatedRate(
                    raw === "" ? "" : Math.min(500000, Number(raw))
                  );
                  clearFieldError("negotiatedRate");
                }}
                className={`w-full rounded-lg border bg-background text-foreground px-3 py-2 focus:outline-none focus:border-[#1a68ff] ${
                  fieldErrors.negotiatedRate ? "border-red-500" : "border-border"
                }`}
              />
              {fieldErrors.negotiatedRate ? (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                  {fieldErrors.negotiatedRate}
                </p>
              ) : (
                <p className="mt-1 text-[10px] text-muted-foreground">
                  ₱500 – ₱500,000
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
            <div className="sm:col-span-2 space-y-2">
              <label className="block font-semibold text-foreground">
                Room Type Mix <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <div className="flex items-center gap-2">
                <select
                  value={mixSelectedType}
                  onChange={(e) => setMixSelectedType(e.target.value)}
                  className="flex-1 min-w-0 rounded-lg border border-border bg-background text-foreground px-2.5 py-2 text-xs focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                >
                  {availableRoomTypes.map((rt) => (
                    <option key={rt} value={rt}>
                      {rt}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={mixCountInput}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/\D/g, "").slice(0, 3);
                    setMixCountInput(
                      raw === "" ? "" : Math.min(500, Number(raw))
                    );
                  }}
                  onBlur={() => {
                    if (mixCountInput === "" || mixCountInput < 1) {
                      setMixCountInput(1);
                    }
                  }}
                  placeholder="Qty"
                  className="w-16 rounded-lg border border-border bg-background text-foreground px-2 py-2 text-xs text-center tabular-nums focus:outline-none focus:border-[#1a68ff]"
                />
                <button
                  type="button"
                  onClick={handleAddMix}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#1a68ff] hover:bg-[#1557d6] text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
              {mixEntries.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {mixEntries.map((m) => (
                    <span
                      key={m.typeName}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[11px] font-semibold"
                    >
                      <span>
                        {m.count} × {m.typeName}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${m.typeName}`}
                        onClick={() =>
                          syncMix(
                            mixEntries.filter((x) => x.typeName !== m.typeName)
                          )
                        }
                        className="hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[10px] text-muted-foreground">
                  Pick a room type, enter quantity, and click Add to mix multiple room types.
                </p>
              )}
              {fieldErrors.roomTypeMix ? (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                  {fieldErrors.roomTypeMix}
                </p>
              ) : null}
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Deposit Confirmed (₱)
              </label>
              <input
                type="number"
                min={0}
                max={200000}
                required
                value={depositPaid}
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setDepositPaid(
                    raw === "" ? "" : Math.min(200000, Number(raw))
                  );
                  clearFieldError("depositPaid");
                }}
                className={`w-full rounded-lg border bg-background text-foreground px-3 py-2 focus:outline-none focus:border-[#1a68ff] ${
                  fieldErrors.depositPaid ? "border-red-500" : "border-border"
                }`}
              />
              {fieldErrors.depositPaid ? (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                  {fieldErrors.depositPaid}
                </p>
              ) : (
                <p className="mt-1 text-[10px] text-muted-foreground">
                  Max ₱200,000
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Arrival Date <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                type="date"
                required
                min={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}
                max={new Date(new Date().getTime() + 548 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}
                value={arrivalDate}
                onChange={(e) => {
                  setArrivalDate(e.target.value);
                  clearFieldError("arrivalDate");
                  clearFieldError("departureDate");
                  clearFieldError("cutoffDate");
                }}
                className={`w-full rounded-lg border bg-background text-foreground px-2.5 py-2 focus:outline-none focus:border-[#1a68ff] ${
                  fieldErrors.arrivalDate ? "border-red-500" : "border-border"
                }`}
              />
              {fieldErrors.arrivalDate ? (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                  {fieldErrors.arrivalDate}
                </p>
              ) : null}
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Departure Date <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                type="date"
                required
                min={arrivalDate || new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}
                max={new Date(new Date().getTime() + 548 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}
                value={departureDate}
                onChange={(e) => {
                  setDepartureDate(e.target.value);
                  clearFieldError("departureDate");
                }}
                className={`w-full rounded-lg border bg-background text-foreground px-2.5 py-2 focus:outline-none focus:border-[#1a68ff] ${
                  fieldErrors.departureDate ? "border-red-500" : "border-border"
                }`}
              />
              {fieldErrors.departureDate ? (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                  {fieldErrors.departureDate}
                </p>
              ) : null}
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Cutoff Date <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                type="date"
                required
                min={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}
                max={arrivalDate || new Date(new Date().getTime() + 548 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}
                value={cutoffDate}
                onChange={(e) => {
                  setCutoffDate(e.target.value);
                  clearFieldError("cutoffDate");
                }}
                className={`w-full rounded-lg border bg-background text-foreground px-2.5 py-2 focus:outline-none focus:border-[#1a68ff] ${
                  fieldErrors.cutoffDate ? "border-red-500" : "border-border"
                }`}
              />
              {fieldErrors.cutoffDate ? (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                  {fieldErrors.cutoffDate}
                </p>
              ) : (
                <p className="mt-1 text-[10px] text-muted-foreground">
                  Before Arrival Date
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block font-semibold text-foreground mb-1">
              Folio Split Routing Rule
            </label>
            <select
              value={routingRule}
              onChange={(e) => setRoutingRule(e.target.value)}
              className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
            >
              <option value="Room & Tax → Master Folio | Incidentals → Individual Folio">
                Room &amp; Tax → Master Folio | Incidentals → Individual Folio
              </option>
              <option value="All Charges (Room + Incidentals) → Master Folio">
                All Charges (Room + Incidentals) → Master Folio
              </option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-border font-semibold text-foreground hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 dark:bg-[#1a68ff] dark:hover:bg-[#1557d6] text-white font-semibold disabled:opacity-50"
            >
              {submitting ? "Creating..." : "Hold Inventory & Create Block"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface OverrideModalProps {
  title: string;
  description: string;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

export function OverrideModal({
  title,
  description,
  submitting,
  onClose,
  onConfirm,
}: OverrideModalProps) {
  const [reason, setReason] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      toast.error("Audit reason is mandatory for supervisor overrides.");
      return;
    }
    await onConfirm(reason.trim());
  };

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="flex items-center justify-between pb-2 border-b border-border">
          <h3 className="text-base font-bold text-foreground">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Mandatory Audit Reason <span className="text-red-500 dark:text-red-400">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter business justification for audit trail..."
              className="w-full rounded-xl border border-border bg-background text-foreground p-3 text-xs focus:outline-none focus:border-[#1a68ff]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-border text-xs font-semibold text-foreground hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
            >
              {submitting ? "Logging..." : "Record Audit & Proceed"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
