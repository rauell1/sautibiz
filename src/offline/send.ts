import type { SyncResult } from "@/lib/sync";
import { finish, queueOf } from "./store";

const AT_ONCE = 50;

/** Sends what is waiting. Returns how many were sent, or null when the server could not take them now. */
export async function sendQueue(shop: string): Promise<number | null> {
  let sent = 0;
  for (;;) {
    const changes = (await queueOf(shop)).slice(0, AT_ONCE);
    if (!changes.length) return sent;
    const response = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shop, sentAt: new Date().toISOString(), changes }),
      signal: AbortSignal.timeout(30_000),
    }).catch(() => null);
    if (!response?.ok) return null;
    const { results } = (await response.json()) as { results: SyncResult[] };
    if (!results.length) return null;
    const news = results.flatMap(({ id, status, notice }) => {
      const about = status === "failed" ? changes.find((c) => c.id === id)?.about : "";
      return notice ? [{ id, text: [about, notice].filter(Boolean).join(" ") }] : [];
    });
    await finish(shop, results.map((r) => r.id), news);
    sent += results.length;
  }
}
