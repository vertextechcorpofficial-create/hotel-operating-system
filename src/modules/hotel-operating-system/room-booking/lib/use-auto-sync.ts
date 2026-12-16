"use client";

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
