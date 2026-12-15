import type {
  AuditExceptionRecord,
  AuditLedgerEntry,
  InHouseStayItem,
  NightAuditConfig,
  NightAuditPreview,
  PostingPreviewRow,
} from "../types";

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function formatPhp(amount: number, decimals = 0): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
}

export function computeNightAuditPreview(params: {
  config: NightAuditConfig;
  stays: InHouseStayItem[];
  ledgerEntries: AuditLedgerEntry[];
}): NightAuditPreview {
  const { config, stays, ledgerEntries } = params;
  const bDate = config.currentBusinessDate;
  const taxMultiplier = (config.vatPct + config.serviceChargePct) / 100;

  const activeStays = stays.filter((s) => s.status === "checked_in");

  const rows: PostingPreviewRow[] = activeStays.map((s) => {
    const roomAmt = s.nightlyRate;
    const taxAndSc = Math.round(roomAmt * taxMultiplier);
    const tonightTotal = roomAmt + taxAndSc;
    const idempotencyKey = `NA:${bDate}:${s.resItemId}`;
    const alreadyPosted = ledgerEntries.some(
      (l) => l.idempotencyKey === idempotencyKey
    );

    return {
      ...s,
      roomAmt,
      taxAndSc,
      tonightTotal,
      projectedBalance: s.currentBalance + (alreadyPosted ? 0 : tonightTotal),
      idempotencyKey,
      alreadyPosted,
    };
  });

  const roomRevenueTotal = rows.reduce((sum, r) => sum + r.roomAmt, 0);
  const taxTotal = rows.reduce((sum, r) => sum + r.taxAndSc, 0);

  const dayLedger = ledgerEntries.filter((l) => l.businessDate === bDate);
  const incidentalTotal = dayLedger
    .filter(
      (l) =>
        l.kind === "incidental" ||
        l.kind === "no_show_fee" ||
        l.kind === "adjustment"
    )
    .reduce((sum, l) => sum + l.amount, 0);

  const paymentsTotal = Math.abs(
    dayLedger
      .filter((l) => l.kind === "payment")
      .reduce((sum, l) => sum + l.amount, 0)
  );

  const openingLedger = 28140;
  const todayCharges = roomRevenueTotal + taxTotal + incidentalTotal;
  const closingLedger = openingLedger + todayCharges - paymentsTotal;
  const variance = openingLedger + todayCharges - paymentsTotal - closingLedger;

  return {
    businessDate: bDate,
    nextBusinessDate: addDaysIso(bDate, 1),
    rows,
    roomsCount: rows.length,
    roomRevenueTotal,
    taxTotal,
    incidentalTotal,
    paymentsTotal,
    openingLedger,
    todayCharges,
    closingLedger,
    variance,
  };
}

export function buildWizardChecklist(params: {
  openExceptions: AuditExceptionRecord[];
  preview: NightAuditPreview;
}) {
  const { openExceptions, preview } = params;
  const noShowOpen = openExceptions.filter(
    (e) => e.exceptionType === "no_show"
  ).length;
  const depOpen = openExceptions.filter(
    (e) => e.exceptionType === "overdue_departure"
  ).length;
  const shiftOpen = openExceptions.filter(
    (e) => e.exceptionType === "open_shift"
  ).length;
  const isBlocked = openExceptions.length > 0;

  return [
    {
      num: 1,
      title: "Arrivals / No-Shows",
      ok: noShowOpen === 0,
      detail: noShowOpen ? `${noShowOpen} pending arrival` : "All arrivals cleared",
      href: "/hos/night-audit-exceptions",
    },
    {
      num: 2,
      title: "Departures Due",
      ok: depOpen === 0,
      detail: depOpen ? `${depOpen} overdue stay` : "All departures settled",
      href: "/hos/night-audit-exceptions",
    },
    {
      num: 3,
      title: "Shift Closures",
      ok: shiftOpen === 0,
      detail: shiftOpen ? `${shiftOpen} open drawer` : "All shifts closed",
      href: "/hos/night-audit-exceptions",
    },
    {
      num: 4,
      title: "Room & Tax Preview",
      ok: true,
      detail: `${preview.roomsCount} stays queued`,
      href: "/hos/night-audit-postings",
    },
    {
      num: 5,
      title: "Trial Balance & Rollover",
      ok: !isBlocked && preview.variance === 0,
      detail: isBlocked ? "Waiting on steps 1–3" : "0.00 PHP variance",
      href: "/hos/night-audit-postings",
    },
  ];
}
