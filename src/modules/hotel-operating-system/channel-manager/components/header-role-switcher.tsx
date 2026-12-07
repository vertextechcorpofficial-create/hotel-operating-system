"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import type { ChannelRole } from "../types";

export const CHANNEL_ROLE_EVENT = "hos-channel-role-change";

const ROLE_OPTIONS: { value: ChannelRole; label: string }[] = [
  { value: "Manager", label: "Revenue / Operations Manager" },
  { value: "SysAdmin", label: "System Administrator (Webhooks/iCal)" },
  { value: "Supervisor", label: "Front Desk Supervisor" },
  { value: "Accounting", label: "Accounting / Folio Auditor" },
];

export function HeaderRoleSwitcher() {
  const [role, setRole] = useState<ChannelRole>("Manager");
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/hos/app-sidebar/user-profile")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { isAdmin?: boolean } | null) => {
        if (active && data?.isAdmin) setIsAdmin(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleChange = (nextRole: ChannelRole) => {
    setRole(nextRole);
    window.dispatchEvent(
      new CustomEvent<ChannelRole>(CHANNEL_ROLE_EVENT, { detail: nextRole })
    );
    toast.info(`Switched active HOS actor role to: ${nextRole}`);
  };

  const activeLabel =
    ROLE_OPTIONS.find((opt) => opt.value === role)?.label || role;

  return (
    <div
      className={`relative hidden md:inline-flex items-center gap-2 bg-muted/70 border border-border rounded-lg px-3 py-1.5 shrink-0 whitespace-nowrap transition-colors ${
        isAdmin ? "hover:bg-muted" : ""
      }`}
    >
      <span className="text-xs font-medium text-muted-foreground leading-none">
        Active Role:
      </span>
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground leading-none">
        <span>{activeLabel}</span>
        {isAdmin ? (
          <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
        ) : null}
      </span>
      {isAdmin ? (
        <select
          value={role}
          onChange={(e) => handleChange(e.target.value as ChannelRole)}
          aria-label="Active HOS Role"
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer dark:[&>option]:bg-card dark:[&>option]:text-foreground"
        >
          {ROLE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      ) : null}
    </div>
  );
}
