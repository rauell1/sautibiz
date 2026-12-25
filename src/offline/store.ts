import type { Snapshot } from "@/lib/snapshot";
import type { Change } from "@/lib/sync";

/*
 * What the Android app keeps on the phone: the last copy of the shop, and
 * what still has to be sent. The queue belongs to a shop, so it survives
 * signing out and never reaches another shop.
 */

export type Waiting = Change & { /** The change in words, in case it cannot be saved. */ about: string };
export interface Saved { snapshot: Snapshot; /** By the phone's own clock. */ savedAt: number }
export interface Notice { id: string; text: string }

let opening: Promise<IDBDatabase> | undefined;
const open = () => (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open("sautibiz", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("kept");
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
}));

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    // "strict" waits until it is really on the disk, because a phone can lose power right after a sale.
    const tx = db.transaction("kept", mode, { durability: "strict" });
    const request = work(tx.objectStore("kept"));
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

/** Reads and writes in one transaction, so two pages cannot overwrite each other. */
const update = <T>(key: string, start: T, change: (value: T) => T) =>
  run("readwrite", (store) => {
    const read = store.get(key);
    read.onsuccess = () => { store.put(change((read.result as T | undefined) ?? start), key); };
  });

export const savedShop = () => run<Saved>("readonly", (s) => s.get("shop"));
export const saveShop = (snapshot: Snapshot) => run("readwrite", (s) => { s.put({ snapshot, savedAt: Date.now() } satisfies Saved, "shop"); });
export const forgetShop = () => run("readwrite", (s) => { s.delete("shop"); });

export const queueOf = async (shop: string) => (await run<Waiting[]>("readonly", (s) => s.get(`queue:${shop}`))) ?? [];
export const addToQueue = (shop: string, changes: Waiting[]) => update<Waiting[]>(`queue:${shop}`, [], (all) => [...all, ...changes]);
export const noticesOf = async (shop: string) => (await run<Notice[]>("readonly", (s) => s.get(`notices:${shop}`))) ?? [];
export const clearNotices = (shop: string) => run("readwrite", (s) => { s.delete(`notices:${shop}`); });

/** Takes sent changes out of the queue and keeps what the owner should hear about, in one step. */
export const finish = (shop: string, sent: string[], news: Notice[]) =>
  run("readwrite", (store) => {
    const queue = store.get(`queue:${shop}`);
    queue.onsuccess = () => { store.put(((queue.result as Waiting[] | undefined) ?? []).filter((c) => !sent.includes(c.id)), `queue:${shop}`); };
    const notices = store.get(`notices:${shop}`);
    notices.onsuccess = () => {
      const old = (notices.result as Notice[] | undefined) ?? [];
      store.put([...old, ...news.filter((n) => !old.some((o) => o.id === n.id))], `notices:${shop}`);
    };
  });
