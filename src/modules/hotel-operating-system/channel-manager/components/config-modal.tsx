"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import {
  validateOtaIcalUrl,
  validateOtaPartnerName,
  validateOtaWebhookSecret,
} from "../lib/channel-engine";
import type { OtaChannel } from "../types";

export interface ChannelConfigDraft {
  id: string;
  name: string;
  apiKeyValid: boolean;
  commissionPct: number;
  icalUrl: string;
}

export interface AddChannelPayload {
  name: string;
  commissionPct: number;
  icalUrl: string;
  webhookSecret?: string;
  apiKeyValid: boolean;
}

interface ConfigModalProps {
  channels: OtaChannel[];
  submitting: boolean;
  onClose: () => void;
  onSave: (configs: ChannelConfigDraft[]) => void;
  onAddChannel: (payload: AddChannelPayload) => Promise<boolean>;
}

interface LocalConfigDraft {
  id: string;
  name: string;
  apiKeyValid: boolean;
  commissionPct: number | "";
  icalUrl: string;
}

export function ConfigModal({
  channels,
  submitting,
  onClose,
  onSave,
  onAddChannel,
}: ConfigModalProps) {
  const [drafts, setDrafts] = useState<LocalConfigDraft[]>(() =>
    channels.map((ch) => ({
      id: ch.id,
      name: ch.name,
      apiKeyValid: ch.apiKeyValid,
      commissionPct: ch.commissionPct,
      icalUrl: ch.icalUrl,
    }))
  );
  const [showAddForm, setShowAddForm] = useState(channels.length === 0);
  const [newName, setNewName] = useState("");
  const [newCommission, setNewCommission] = useState<number | "">(15);
  const [newIcalUrl, setNewIcalUrl] = useState("");
  const [newSecret, setNewSecret] = useState("");
  const [newApiValid, setNewApiValid] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameCheck = validateOtaPartnerName(newName);
    if (!nameCheck.ok) {
      setFormError(nameCheck.error || "Invalid Partner / Business Name.");
      return;
    }
    const urlCheck = validateOtaIcalUrl(newIcalUrl);
    if (!urlCheck.ok) {
      setFormError(urlCheck.error || "Invalid iCal / Sync Endpoint Link.");
      return;
    }
    const secretCheck = validateOtaWebhookSecret(newSecret);
    if (!secretCheck.ok) {
      setFormError(secretCheck.error || "Invalid Webhook Secret format.");
      return;
    }
    setFormError(null);
    const ok = await onAddChannel({
      name: newName.trim(),
      commissionPct: Math.max(0, Math.min(40, Number(newCommission) || 0)),
      icalUrl: newIcalUrl.trim(),
      webhookSecret: newSecret.trim() || undefined,
      apiKeyValid: newApiValid,
    });
    if (ok) {
      setNewName("");
      setNewCommission(15);
      setNewIcalUrl("");
      setNewSecret("");
      setShowAddForm(false);
    }
  };

  const handleSaveDrafts = () => {
    for (let idx = 0; idx < drafts.length; idx++) {
      const d = drafts[idx];
      const urlCheck = validateOtaIcalUrl(d.icalUrl);
      if (!urlCheck.ok) {
        updateDraft(idx, { apiKeyValid: false });
        setFormError(`${d.name}: ${urlCheck.error}`);
        return;
      }
    }
    setFormError(null);
    onSave(
      drafts.map((d) => ({
        ...d,
        commissionPct: Math.max(
          0,
          Math.min(40, Number(d.commissionPct) || 0)
        ),
      }))
    );
  };

  const updateDraft = (
    idx: number,
    patch: Partial<Omit<LocalConfigDraft, "id" | "name">>
  ) => {
    setDrafts((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xl max-w-xl w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div>
            <h3 className="text-base font-bold text-foreground">
              OTA Channel Credentials, Commission &amp; iCal Endpoints
            </h3>
            <p className="text-xs text-muted-foreground">
              Invalid credentials automatically disable sync controls to prevent
              partial inventory drift.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-muted-foreground hover:text-foreground p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1 text-xs">
          {formError ? (
            <div
              role="alert"
              className="p-3 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-medium"
            >
              {formError}
            </div>
          ) : null}
          {drafts.length === 0 && !showAddForm ? (
            <div className="p-4 rounded-xl border border-dashed border-border text-center text-muted-foreground">
              No OTA channels configured yet. Add a booking partner below.
            </div>
          ) : null}

          {drafts.map((ch, idx) => (
            <div
              key={ch.id}
              className="p-3.5 rounded-xl border border-border bg-muted/40 space-y-2.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-foreground">
                  {ch.name} ({ch.id})
                </span>
                <label className="inline-flex items-center gap-1.5 font-semibold text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ch.apiKeyValid}
                    onChange={(e) =>
                      updateDraft(idx, { apiKeyValid: e.target.checked })
                    }
                    className="rounded accent-[#1a68ff]"
                  />
                  <span>Valid API Credentials</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-muted-foreground mb-0.5">
                    Commission %
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    value={ch.commissionPct}
                    onChange={(e) =>
                      updateDraft(idx, {
                        commissionPct:
                          e.target.value === ""
                            ? ""
                            : Math.max(0, Math.min(40, Number(e.target.value))),
                      })
                    }
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-foreground focus:outline-none focus:border-[#1a68ff]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-muted-foreground mb-0.5">
                    iCal Sync URL
                  </label>
                  <input
                    type="text"
                    value={ch.icalUrl}
                    onChange={(e) =>
                      updateDraft(idx, { icalUrl: e.target.value })
                    }
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-[11px] text-foreground focus:outline-none focus:border-[#1a68ff]"
                  />
                </div>
              </div>
            </div>
          ))}

          {showAddForm ? (
            <form
              onSubmit={handleCreateChannel}
              className="p-3.5 rounded-xl border border-[#1a68ff]/40 bg-[#1a68ff]/5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-foreground">
                  Add New Booking Partner / OTA
                </span>
                {drafts.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    Cancel
                  </button>
                ) : null}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-muted-foreground mb-0.5">
                    Partner / Business Name <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Booking.com, Agoda, Trip.com"
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-foreground focus:outline-none focus:border-[#1a68ff]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-muted-foreground mb-0.5">
                    Commission %
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    value={newCommission}
                    onChange={(e) =>
                      setNewCommission(
                        e.target.value === ""
                          ? ""
                          : Math.max(0, Math.min(40, Number(e.target.value)))
                      )
                    }
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-foreground focus:outline-none focus:border-[#1a68ff]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-muted-foreground mb-0.5">
                    iCal / Sync Endpoint Link <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newIcalUrl}
                    onChange={(e) => setNewIcalUrl(e.target.value)}
                    placeholder="https://admin.booking.com/ical/..."
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-foreground focus:outline-none focus:border-[#1a68ff]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-muted-foreground mb-0.5">
                    Webhook Secret (Optional)
                  </label>
                  <input
                    type="text"
                    value={newSecret}
                    onChange={(e) => setNewSecret(e.target.value)}
                    placeholder="whsec_..."
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-foreground focus:outline-none focus:border-[#1a68ff]"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-foreground">
                  <input
                    type="checkbox"
                    checked={newApiValid}
                    onChange={(e) => setNewApiValid(e.target.checked)}
                    className="rounded accent-[#1a68ff]"
                  />
                  <span>Activate Partner Immediately</span>
                </label>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-3.5 py-1.5 rounded-lg bg-[#1a68ff] hover:bg-[#1557d6] text-white text-xs font-semibold disabled:opacity-50"
                >
                  Add Partner
                </button>
              </div>
            </form>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border">
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-semibold text-foreground hover:bg-muted"
          >
            <Plus className="w-3.5 h-3.5" />
            {showAddForm ? "Hide Add Form" : "Add Partner / OTA"}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-border text-xs font-semibold text-foreground hover:bg-muted"
            >
              Close
            </button>
            {drafts.length > 0 ? (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSaveDrafts}
                className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 dark:bg-[#1a68ff] dark:hover:bg-[#1557d6] text-white text-xs font-semibold disabled:opacity-50"
              >
                Save &amp; Validate Tokens
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
