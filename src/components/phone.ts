import type { LowItem } from "@/lib/low";
import type { Lang } from "@/lib/types";
import type { Waiting } from "@/offline/store";
import { hintsFor, pickHeard } from "./hints";
import type { Recognition } from "./voice";

/*
 * The Android app shows this website and adds what a web page cannot do.
 * It only offers this connection to pages from our own address. An installed
 * app can be older than the website, so messages may be added, never changed.
 */

type ToApp =
  | { type: "open"; language: Lang; shop: string }
  | { type: "closed" }
  | { type: "listen"; id: number; language: Lang; hints: string[]; offline: boolean }
  | { type: "stopListening" | "cancelListening"; id: number }
  | { type: "speak"; id: number; text: string; language: Lang; rate: number }
  | { type: "hush" }
  | { type: "low"; shop: string; language: Lang; items: LowItem[] }
  | { type: "queue"; shop: string; changes: Waiting[] }
  | { type: "addButton" | "checkUpdate" | "installUpdate" }
  | { type: "getVoice"; language: Lang };

export interface AppInfo { version: string; voices: Partial<Record<Lang, boolean>>; canAddButton: boolean; /** TalkBack or another screen reader is reading the screen. */ screenReader?: boolean; update: string | null }

type FromApp =
  | ({ type: "app" } & AppInfo)
  | { type: "startListening" }
  | { type: "hearing"; id: number; text: string }
  | { type: "heard"; id: number; guesses: string[] }
  | { type: "notHeard"; id: number; error: string }
  | { type: "spoken"; id: number };

interface Port { postMessage(message: string): void; onmessage: ((event: { data: string }) => void) | null }

const listeners = new Set<(message: FromApp) => void>();
let info: AppInfo | undefined;
let connected: Port | undefined;
let count = 0;

/** The connection to the Android app, or undefined in an ordinary browser. */
function port(): Port | undefined {
  if (typeof window === "undefined") return undefined;
  const found = (window as unknown as { SautiBizPhone?: Port }).SautiBizPhone;
  if (found && found !== connected) {
    connected = found;
    found.onmessage = ({ data }) => {
      const message = JSON.parse(data) as FromApp;
      if (message.type === "app") info = message;
      for (const listener of [...listeners]) listener(message);
    };
  }
  return found;
}

export const inApp = () => Boolean(port());
export const appInfo = () => info;
export const screenReaderOn = () => info?.screenReader === true;
export const tell = (message: ToApp) => port()?.postMessage(JSON.stringify(message));
export function onPhone(listener: (message: FromApp) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Android's own speech recognition, in the shape of the browser's. */
export function phoneRecognition(language: Lang): Recognition {
  const id = (count += 1);
  let off = () => {};
  const recognition: Recognition = {
    lang: language, interimResults: true, continuous: false, onresult: null, onerror: null, onend: null,
    start() {
      const heard = (text: string, isFinal: boolean) => recognition.onresult?.({ results: [{ isFinal, 0: { transcript: text } }] });
      off = onPhone((m) => {
        if (!("id" in m) || m.id !== id) return;
        if (m.type === "hearing") return heard(m.text, false);
        if (m.type === "heard") heard(pickHeard(m.guesses, hintsFor()), true);
        else if (m.type === "notHeard") recognition.onerror?.({ error: m.error });
        else return;
        off();
        recognition.onend?.();
      });
      tell({ type: "listen", id, language, hints: hintsFor(), offline: document.documentElement.hasAttribute("data-offline") });
    },
    stop: () => tell({ type: "stopListening", id }),
    abort() {
      off();
      tell({ type: "cancelListening", id });
    },
  };
  return recognition;
}

export function phoneSpeak(text: string, language: Lang, rate: number, done: () => void): void {
  const id = (count += 1);
  const off = onPhone((m) => {
    if (m.type !== "spoken" || m.id !== id) return;
    off();
    done();
  });
  tell({ type: "speak", id, text, language, rate });
}
