"use client";

import { useEffect, useRef } from "react";

const SYNC_CHANNEL = "hos-live-sync";

export function broadcastHosSync(topic: string): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return;
  }
  try {
    const channel = new BroadcastChannel(SYNC_CHANNEL);
    channel.postMessage({ topic, ts: Date.now() });
    channel.close();
  } catch {
    // Ignore BroadcastChannel errors in restricted contexts
  }
}

export function useHosAutoSync(
  topics: string[],
  onSync: () => void | Promise<void>,
  options?: { paused?: boolean; intervalMs?: number }
): void {
  const onSyncRef = useRef(onSync);
  useEffect(() => {
    onSyncRef.current = onSync;
  }, [onSync]);

  const paused = options?.paused ?? false;
  const intervalMs = options?.intervalMs ?? 12_000;
  const topicsKey = topics.join("|");

  useEffect(() => {
    if (paused || typeof window === "undefined") return;

    const trigger = () => {
      if (document.visibilityState === "hidden") return;
      void onSyncRef.current();
    };

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(SYNC_CHANNEL);
        const allowed = new Set(topicsKey.split("|").filter(Boolean));
        channel.onmessage = (event: MessageEvent<{ topic?: string }>) => {
          if (event.data?.topic && allowed.has(event.data.topic)) {
            trigger();
          }
        };
      } catch {
        channel = null;
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === "visible") trigger();
    };
    window.addEventListener("focus", trigger);
    document.addEventListener("visibilitychange", onVisibility);

    const timer = window.setInterval(trigger, intervalMs);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", trigger);
      document.removeEventListener("visibilitychange", onVisibility);
      channel?.close();
    };
  }, [paused, intervalMs, topicsKey]);
}
