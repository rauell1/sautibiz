"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { AssistantReply, Settings } from "@/lib/types";
import type { UiText } from "@/lib/ui";
import { canSpeak, createRecognition, speak, stopSpeaking, tone, type Recognition } from "./voice";

/*
 * One conversation for the whole app, so the yellow button works the same way
 * on every page and a question is not lost when the owner moves to another one.
 */

type State = "idle" | "listening" | "thinking" | "speaking";
export interface Turn { id: number; said: string; reply: AssistantReply }
interface AskOptions { actionId?: string; byVoice?: boolean; quick?: { do: "sale" | "stock"; productId: string } }

interface Assistant {
  t: UiText;
  state: State;
  turns: Turn[];
  /** What the microphone has picked up so far. */
  hearing: string;
  notice: string;
  /** True when replies are shown and announced, not spoken by the app. */
  silent: boolean;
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

export function AssistantProvider({ t, settings, children }: { t: UiText; settings: Settings; children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [state, setState] = useState<State>("idle");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [hearing, setHearing] = useState("");
  const [notice, setNotice] = useState("");
  const [silent, setSilent] = useState(!settings.speak);
  const [open, setOpen] = useState(false);
  const recognition = useRef<Recognition | null>(null);
  const busy = useRef(false);
  const spoken = useRef(false);
  const count = useRef(0);
  // Goes up when the owner moves to another page, so a late reply does not start speaking or listening there.
  const visit = useRef(0);
  const field = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const answered = useRef(false);
  const listenRef = useRef<() => void>(() => {});
  const { language, rate, handsFree } = settings;

  const say = useCallback(
    (reply: AssistantReply, byVoice: boolean) => {
      const next = () => {
        setState("idle");
        if (byVoice && (reply.expectsAnswer || handsFree)) listenRef.current();
      };
      if (!settings.speak) return next();
      setState("speaking");
      speak(reply.text, language, rate, next);
    },
    [handsFree, language, rate, settings.speak],
  );

  const ask = useCallback(
    async (text: string, { actionId, byVoice = false, quick }: AskOptions = {}) => {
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
      const body = JSON.stringify({ text: text.trim(), actionId, quick, requestId: crypto.randomUUID?.() });
      const post = () => fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body });
      let reply: AssistantReply;
      try {
        const response = await post().catch(post);
        reply = response.status === 401 ? problem(t.signedOut) : response.ok ? await response.json() : problem(t.offline);
      } catch {
        reply = problem(t.offline);
      }
      busy.current = false;
      count.current += 1;
      setTurns((all) => [{ id: count.current, said: text.trim(), reply }, ...all].slice(0, 30));
      if (here === visit.current) say(reply, byVoice);
      else setState("idle");
      // Brings the page behind the reply, and the number of waiting messages, up to date.
      if (reply.kind === "saved") router.refresh();
    },
    [router, say, t],
  );

  const listen = useCallback(() => {
    stopSpeaking();
    setOpen(true);
    const r = createRecognition(language);
    if (!r) {
      setNotice(t.noMic);
      // The field may only appear with this press.
      setTimeout(() => field.current?.focus());
      return;
    }
    recognition.current?.abort();
    recognition.current = r;
    let heard = "";
    let failed = "";
    r.onresult = (event) => {
      heard = Array.from(event.results).map((result) => result[0].transcript).join(" ");
      setHearing(heard);
    };
    r.onerror = (event) => { failed = event.error; };
    r.onend = () => {
      if (recognition.current !== r) return;
      recognition.current = null;
      tone("stop");
      if (heard.trim()) return void ask(heard, { byVoice: true });
      setState("idle");
      if (failed === "not-allowed" || failed === "service-not-allowed") setNotice(t.micBlocked);
      else if (failed === "network") setNotice(t.voiceOffline);
      else if (failed !== "aborted") setNotice(t.notHeard);
    };
    setNotice("");
    setHearing("");
    tone("start");
    try {
      r.start();
      setState("listening");
    } catch {
      recognition.current = null;
      setState("idle");
      setNotice(t.micBlocked);
    }
  }, [ask, language, t]);

  useEffect(() => { listenRef.current = listen; }, [listen]);

  useEffect(() => {
    if (!createRecognition(language)) setNotice(t.noMic);
    const check = () => {
      const missing = settings.speak && !canSpeak(language);
      setSilent(!settings.speak || missing);
      setNotice((now) => (missing ? now || t.noVoice : now === t.noVoice ? "" : now));
    };
    check();
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.addEventListener("voiceschanged", check);
    return () => speechSynthesis.removeEventListener("voiceschanged", check);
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
    t, state, turns, hearing, notice, silent, open, field, button, ask,
    answer: (text, actionId) => {
      answered.current = true;
      return ask(text, { actionId, byVoice: spoken.current });
    },
    press: () => {
      if (state === "listening") recognition.current?.stop();
      else if (state !== "thinking") listen();
    },
    repeat: () => { if (latest) say(latest, false); },
    hush: () => { stopSpeaking(); setState("idle"); },
    dismiss: () => { quiet(); setOpen(false); },
  };
  return <Context value={value}>{children}</Context>;
}
