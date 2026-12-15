import type {
  IncidentStatus,
  PatrolCheckpoint,
  SecurityIncident,
  SecurityRole,
  VisitorPass,
  VisitorPassStatus,
  WatchlistGuest,
} from "../types";

export const CONFIDENTIAL_AUTHORIZED_ROLES: readonly SecurityRole[] = [
  "duty_manager",
  "gm",
];

export function canAccessConfidential(role: SecurityRole): boolean {
  return CONFIDENTIAL_AUTHORIZED_ROLES.includes(role);
}

export function canAuthorizeManagerActions(role: SecurityRole): boolean {
  return role === "duty_manager" || role === "gm";
}

/**
 * Normalizes a JWT role/department string into one of the four HOS Security RBAC roles.
 */
export function resolveSecurityRoleFromClaims(
  rawRole: string | null | undefined
): SecurityRole {
  const normalized = (rawRole ?? "").trim().toLowerCase();
  if (
    normalized.includes("gm") ||
    normalized.includes("general manager") ||
    normalized.includes("legal") ||
    normalized.includes("hr") ||
    normalized.includes("admin")
  ) {
    return "gm";
  }
  if (
    normalized.includes("duty") ||
    normalized.includes("chief") ||
    normalized.includes("manager") ||
    normalized.includes("supervisor")
  ) {
    return "duty_manager";
  }
  if (
    normalized.includes("front") ||
    normalized.includes("desk") ||
    normalized.includes("reception")
  ) {
    return "front_desk";
  }
  if (normalized.includes("security") || normalized.includes("officer")) {
    return "security_officer";
  }
  // Default authenticated HOS operator in dev/admin sessions has duty_manager access unless restricted
  return "duty_manager";
}

export function computeVisitorStatus(
  pass: Pick<VisitorPass, "status" | "expectedOutAt" | "checkedOutAt">,
  nowMs: number = Date.now()
): VisitorPassStatus {
  if (pass.checkedOutAt || pass.status === "checked_out") {
    return "checked_out";
  }
  const expMs = Date.parse(pass.expectedOutAt);
  if (!Number.isNaN(expMs) && nowMs > expMs) {
    return "overdue";
  }
  return "checked_in";
}

export function applyConfidentialityShieldToIncidents(
  incidents: SecurityIncident[],
  role: SecurityRole
): SecurityIncident[] {
  if (canAccessConfidential(role)) {
    return incidents;
  }
  return incidents.filter((inc) => !inc.isConfidential);
}

export function applyConfidentialityShieldToWatchlist(
  guests: WatchlistGuest[],
  role: SecurityRole
): WatchlistGuest[] {
  if (canAccessConfidential(role)) {
    return guests;
  }
  return guests.map((g) => ({
    ...g,
    securityNote: null,
    securityNoteRedacted: Boolean(g.securityNote),
  }));
}

export function computePatrolCompliancePct(
  checkpoints: PatrolCheckpoint[]
): number {
  if (checkpoints.length === 0) return 100;
  const scanned = checkpoints.filter((c) => c.lastScannedAt !== null).length;
  return Math.round((scanned / checkpoints.length) * 100);
}

export function canTransitionIncidentStatus(
  current: IncidentStatus,
  next: IncidentStatus
): boolean {
  if (current === "closed") return false;
  return current !== next;
}

export function formatPeso(amount: number | null | undefined): string {
  if (amount == null || Number.isNaN(amount)) return "₱0.00";
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatManilaTimeLabel(isoOrLocal: string | null): string {
  if (!isoOrLocal) return "—";
  const d = new Date(isoOrLocal);
  if (Number.isNaN(d.getTime())) return isoOrLocal;
  return d.toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}
