"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { readDecision } from "@/lib/language/parse";
import type { AssistantReply, Settings } from "@/lib/types";
import type { UiText } from "@/lib/ui";
import { savedShop, addToQueue } from "@/offline/store";
import { carried, carryOver } from "./carry";
import { inApp, onPhone, screenReaderOn } from "./phone";
import type { SpeakState } from "./speak-button";
import { canSpeak, createRecognition, listenOnce, onVoices, speak, stopSpeaking, tone, whyNotHeard, type Listening } from "./voice";

/*
 * One conversation for the whole app, so the yellow button works the same way
 * on every page and a question is not lost when the owner moves to another one.
 */

export interface Turn { id: number; said: string; reply: AssistantReply }
export interface AskOptions { actionId?: string; byVoice?: boolean; quick?: { do: "sale" | "stock"; productId: string }; requestId?: string }
/** Answers a sentence without the server, when the shop on the phone is open. */
export type Backend = (input: { text: string; actionId?: string; quick?: AskOptions["quick"]; requestId?: string }) => Promise<AssistantReply>;

interface Assistant {
  t: UiText;
  state: SpeakState;
  /** True while a spoken reply is read that the app will listen after. */
  willListen: boolean;
  turns: Turn[];
  /** What the microphone has picked up so far. */
  hearing: string;
  notice: string;
  /** True when replies are shown and announced, not spoken by the app. */
  silent: boolean;
  /** True without internet, when changes only wait on this phone. */
  onPhone: boolean;
  /** Whether the reply is showing on pages other than Talk. */
  open: boolean;
  field: RefObject<HTMLInputElement | null>;
  button: RefObject<HTMLButtonElement | null>;
  ask: (text: string, options?: AskOptions) => Promise<void>;
  /** Answers the current question, and keeps listening if the conversation is spoken. */
  answer: (text: string, actionId?: string) => Promise<void>;
  press: () => void;
  repeat: () => void;
  hush: () => void;
  dismiss: () => void;
}

const Context = createContext<Assistant | null>(null);
export const useAssistant = () => useContext(Context)!;

const problem = (text: string): AssistantReply => ({ text, kind: "problem", expectsAnswer: false });

export function AssistantProvider({ t, settings, backend, children }: { t: UiText; settings: Settings; backend?: Backend; children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [state, setState] = useState<SpeakState>("idle");
  const [willListen, setWillListen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [hearing, setHearing] = useState("");
  const [notice, setNotice] = useState("");
  const [silent, setSilent] = useState(!settings.speak);
  const [open, setOpen] = useState(false);
  const recognition = useRef<Listening | null>(null);
  const busy = useRef(false);
  const spoken = useRef(false);
  const count = useRef(0);
  // Goes up when the owner moves to another page, so a late reply does not start speaking or listening there.
  const visit = useRef(0);
  const field = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const answered = useRef(false);
  /** The question on the server that waits for a yes. */
  const question = useRef<string | undefined>(undefined);
  const listenRef = useRef<() => void>(() => {});
  const { language, rate, handsFree } = settings;

  const say = useCallback(
    (reply: AssistantReply, byVoice: boolean) => {
      // TalkBack is about to read the reply. The app stays quiet, and does not listen to TalkBack either.
      if (screenReaderOn()) return setState("idle");
      const listens = byVoice && (reply.expectsAnswer || handsFree);
      const next = () => {
        setState("idle");
        if (listens) listenRef.current();
      };
      if (!settings.speak) return next();
      setState("speaking");
      setWillListen(listens);
      speak(reply.aloud ?? reply.text, language, rate, next);
    },
    [handsFree, language, rate, settings.speak],
  );

  const ask = useCallback(
    async (text: string, { actionId, byVoice = false, quick, requestId = crypto.randomUUID?.() }: AskOptions = {}) => {
      if (!text.trim() || busy.current) return;
      busy.current = true;
      spoken.current = byVoice;
      const here = visit.current;
      const active = recognition.current;
      recognition.current = null;
      active?.abort();
      stopSpeaking();
      setNotice("");
      setHearing("");
      setOpen(true);
      setState("thinking");
      // The same request id on a second try means the server cannot save it twice.
      const input = { text: text.trim(), actionId, quick, requestId };
      const body = JSON.stringify(input);
      const post = () => fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body });
      let reply: AssistantReply;
      try {
        if (backend) reply = await backend(input);
        else {
          // Without internet nothing leaves the phone, so the owner can be told for certain that nothing was saved.
          if (!navigator.onLine && !inApp()) reply = problem(t.noInternet);
          else {
            const response = await post().catch(post);
            reply = response.status === 401 ? problem(t.signedOut) : response.ok ? await response.json() : problem(t.offline);
          }
        }
      } catch (error) {
        if (backend) console.error("The shop on this phone failed:", error);
        const shop = !backend && inApp() ? (await savedShop().catch(() => undefined))?.snapshot.business.id : undefined;
        if (shop) {
          // The yes may or may not have arrived. Sending it again later saves the change once either way.
          const asked = actionId ?? question.current;
          const lost = asked && readDecision(text) === "yes";
          if (lost) {
            await addToQueue(shop, [{ id: crypto.randomUUID(), at: new Date().toISOString(), command: { do: "answer", actionId: asked }, about: "" }]);
          }
          return carryOver(lost ? { said: input.text, reply: t.savedLater, byVoice } : { ...input, byVoice });
        }
        reply = problem(backend ? t.failed : t.offline);
      }
      question.current = reply.confirmId;
      busy.current = false;
      count.current += 1;
      setTurns((all) => [{ id: count.current, said: text.trim(), reply }, ...all].slice(0, 30));
      if (here === visit.current) say(reply, byVoice);
      else setState("idle");
      // Brings the page behind the reply, and the number of waiting messages, up to date.
      if (reply.kind === "saved") router.refresh();
    },
    [backend, router, say, t],
  );

  const listen = useCallback(() => {
    stopSpeaking();
    setOpen(true);
    recognition.current?.abort();
    const active = listenOnce(language, {
      hearing: setHearing,
      done: (heard, failed) => {
        recognition.current = null;
        tone("stop");
        if (heard) return void ask(heard, { byVoice: true });
        setState("idle");
        setNotice(whyNotHeard(failed, t));
      },
    });
    recognition.current = active;
    if (!active) {
      setNotice(t.noMic);
      // The field may only appear with this press.
      setTimeout(() => field.current?.focus());
      return;
    }
    setNotice("");
    setHearing("");
    tone("start");
    setState("listening");
  }, [ask, language, t]);

  useEffect(() => { listenRef.current = listen; }, [listen]);

  const askRef = useRef(ask);
  useEffect(() => { askRef.current = ask; }, [ask]);
  useEffect(() => {
    // The button on the home screen starts listening as soon as the page is ready.
    const off = onPhone((m) => { if (m.type === "startListening" && !busy.current) listenRef.current(); });
    // A sentence that was under way when the connection was lost, or came back, continues here.
    const waiting = carried();
    if (!waiting) return off;
    if (!("reply" in waiting)) void askRef.current(waiting.text, waiting);
    else {
      const reply: AssistantReply = { text: waiting.reply, kind: "answer", expectsAnswer: false };
      count.current += 1;
      setTurns([{ id: count.current, said: waiting.said, reply }]);
      setOpen(true);
      say(reply, false);
    }
    return off;
    // Once for each page load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!createRecognition(language)) setNotice(t.noMic);
    const check = () => {
      const missing = settings.speak && !canSpeak(language);
      setSilent(!settings.speak || missing || screenReaderOn());
      if (screenReaderOn()) stopSpeaking();
      setNotice((now) => (missing ? now || t.noVoice : now === t.noVoice ? "" : now));
    };
    check();
    return onVoices(check);
  }, [language, settings.speak, t]);

  const quiet = useCallback(() => {
    const active = recognition.current;
    recognition.current = null;
    active?.abort();
    stopSpeaking();
    setHearing("");
    if (!busy.current) setState("idle");
  }, []);

  // Moving to another page ends listening and speaking, and puts the reply away.
  useEffect(() => {
    setOpen(false);
    return () => {
      visit.current += 1;
      quiet();
    };
  }, [path, quiet]);

  // The Yes or No that was pressed is gone now, so keyboard and screen reader focus needs a new place.
  useEffect(() => {
    if (answered.current && document.activeElement === document.body) button.current?.focus({ preventScroll: true });
    answered.current = false;
  }, [turns]);

  const latest = turns[0]?.reply;
  const value: Assistant = {
    t, state, willListen: willListen && state === "speaking", turns, hearing, notice, silent, onPhone: Boolean(backend), open, field, button, ask,
    answer: (text, actionId) => {
      answered.current = true;
      return ask(text, { actionId, byVoice: spoken.current });
    },
    press: () => {
      if (state === "listening") recognition.current?.stop();
      else if (state !== "thinking") listen();
    },
    repeat: () => { if (latest) say({ ...latest, aloud: undefined }, false); },
    hush: () => { stopSpeaking(); setState("idle"); },
    dismiss: () => { quiet(); setOpen(false); },
  };
  return <Context value={value}>{children}</Context>;
}
