"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { lowItems } from "@/lib/low";
import type { Snapshot } from "@/lib/snapshot";
import type { Lang } from "@/lib/types";
import { fill, type UiText } from "@/lib/ui";
import { sendQueue } from "@/offline/send";
import { clearNotices, forgetShop, noticesOf, queueOf, saveShop, type Notice } from "@/offline/store";
import { setHints } from "./hints";
import { appInfo, inApp, onPhone, tell, type AppInfo } from "./phone";

/** Shares what is on this phone with the app, for alerts and for sending while the app is closed. */
export async function tellPhone(snapshot: Snapshot, products: Parameters<typeof lowItems>[0]): Promise<void> {
  const { id: shop, settings: { language } } = snapshot.business;
  setHints(products);
  tell({ type: "low", shop, language, items: lowItems(products, language) });
  tell({ type: "queue", shop, changes: await queueOf(shop) });
}

/** What the owner should check after working offline. */
export function Notices({ t, shop, version }: { t: UiText; shop: string; version: number }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  useEffect(() => { if (inApp()) noticesOf(shop).then(setNotices, () => {}); }, [shop, version]);
  if (!notices.length) return null;
  return (
    <section className="notice" role="status" aria-label={t.notices}>
      <div>
        <h2>{t.notices}</h2>
        <ul>{notices.map((n) => <li key={n.id}>{n.text}</li>)}</ul>
        <button type="button" onClick={() => { setNotices([]); void clearNotices(shop); }}>{t.noticesDone}</button>
      </div>
    </section>
  );
}

function useAppInfo(): AppInfo | undefined {
  const [info, setInfo] = useState<AppInfo>();
  useEffect(() => {
    setInfo(appInfo());
    return onPhone((m) => { if (m.type === "app") setInfo(m); });
  }, []);
  return info;
}

export function UpdateNote({ t }: { t: UiText }) {
  const update = useAppInfo()?.update;
  if (!update) return null;
  return (
    <div className="notice" role="status">
      <p>{fill(t.updateReady, { version: update })} <button type="button" className="plain" onClick={() => tell({ type: "installUpdate" })}>{t.updateNow}</button></p>
    </div>
  );
}

/** Inside the Android app: keeps a copy of the shop for when there is no internet, and sends what was recorded without it. */
export function AppLink({ t, shop, language, stamp }: { t: UiText; shop: string; language: Lang; /** New whenever the server has drawn the page again. */ stamp: number }) {
  const router = useRouter();
  const [round, setRound] = useState(0);

  const refresh = useCallback(async () => {
    const sent = await sendQueue(shop);
    if (sent) {
      setRound((n) => n + 1);
      router.refresh();
    }
    const response = await fetch("/api/offline", { cache: "no-store" });
    if (!response.ok) return;
    const snapshot = (await response.json()) as Snapshot;
    if (snapshot.business.id !== shop) return;
    await saveShop(snapshot);
    await tellPhone(snapshot, snapshot.rows.products.filter((p) => !p.archived_at).map((p) => ({
      id: String(p.id), name: String(p.name), aliases: p.aliases as string[], unit: String(p.unit),
      priceCents: 0, costCents: null, stock: Number(p.stock), lowStockAt: Number(p.low_stock_at),
    })));
  }, [router, shop]);

  useEffect(() => {
    if (!inApp()) return;
    tell({ type: "open", language, shop });
    navigator.serviceWorker?.register("/app-worker.js", { scope: "/app" }).catch((error) => console.error("Offline use could not be set up:", error));
  }, [language, shop]);

  useEffect(() => {
    if (!inApp()) return;
    // The next change, or the next visit, tries again.
    refresh().catch((error) => console.warn("The copy on this phone is not up to date:", error));
  }, [refresh, stamp]);

  return <><Notices t={t} shop={shop} version={round} /><UpdateNote t={t} /></>;
}

/** On the pages for people who are signed out: the copy of the shop goes. What was not sent yet stays for its owner. */
export function SignedOut() {
  useEffect(() => {
    if (!inApp()) return;
    tell({ type: "closed" });
    void forgetShop().catch(() => {});
  }, []);
  return null;
}

export function AppSettings({ t, language }: { t: UiText; language: Lang }) {
  const info = useAppInfo();
  if (!info) return null;
  return (
    <section className="panel stack">
      <h2>{t.phoneApp}</h2>
      <p>{fill(t.appVersion, { version: info.version })}</p>
      <div className="row">
        {info.canAddButton && <button type="button" onClick={() => tell({ type: "addButton" })}>{t.addButton}</button>}
        <button type="button" onClick={() => tell({ type: "getVoice", language })}>{t.getVoice}</button>
        <button type="button" onClick={() => tell({ type: "checkUpdate" })}>{t.checkUpdate}</button>
      </div>
    </section>
  );
}
