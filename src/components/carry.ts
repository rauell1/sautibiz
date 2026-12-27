import type { AskOptions } from "./assistant";

/*
 * When the connection drops in the middle of a sentence, the app moves to
 * the shop on the phone, and back again later. This takes the sentence along.
 */

type Carried = (AskOptions & { text: string }) | { said: string; reply: string; byVoice: boolean };
const KEY = "sautibiz-carried";

/** Loads the page again. Without a connection, the service worker answers with the shop on the phone. */
export function carryOver(what: Carried): void {
  sessionStorage.setItem(KEY, JSON.stringify(what));
  window.location.assign("/app");
}

export function carried(): Carried | null {
  const text = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  return text ? (JSON.parse(text) as Carried) : null;
}
