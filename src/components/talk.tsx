"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AssistantReply, Settings } from "@/lib/types";
import type { UiText } from "@/lib/ui";
import { Icon } from "./icon";
import { canSpeak, createRecognition, speak, stopSpeaking, tone, type Recognition } from "./voice";

type State = "idle" | "listening" | "thinking" | "speaking";
interface Turn { id: number; said: string; reply: AssistantReply }

const problem = (text: string): AssistantReply => ({ text, kind: "problem", expectsAnswer: false });

export function Talk({ t, settings, greeting }: { t: UiText; settings: Settings; greeting: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>("idle");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [hearing, setHearing] = useState("");
  const [notice, setNotice] = useState("");
  const [silent, setSilent] = useState(!settings.speak);
  const recognition = useRef<Recognition | null>(null);
  const busy = useRef(false);
  const count = useRef(0);
  const field = useRef<HTMLInputElement>(null);
  const answer = useRef<HTMLElement>(null);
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
    async (text: string, { actionId, byVoice = false }: { actionId?: string; byVoice?: boolean } = {}) => {
      if (!text.trim() || busy.current) return;
      busy.current = true;
      stopSpeaking();
      setNotice("");
      setHearing("");
      setState("thinking");
      // The same request id on a second try means the server cannot save it twice.
      const body = JSON.stringify({ text: text.trim(), actionId, requestId: crypto.randomUUID?.() });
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
      say(reply, byVoice);
      // Keeps the number of waiting messages in the menu right.
      if (reply.kind === "saved") router.refresh();
    },
    [router, say, t],
  );

  const listen = useCallback(() => {
    stopSpeaking();
    const r = createRecognition(language);
    if (!r) {
      setNotice(t.noMic);
      field.current?.focus();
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

  // On a small screen the Yes and No buttons could otherwise land below the fold. Focus does not move.
  useEffect(() => { if (turns.length) answer.current?.scrollIntoView({ block: "nearest" }); }, [turns]);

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

  useEffect(() => () => {
    const active = recognition.current;
    recognition.current = null;
    active?.abort();
    stopSpeaking();
  }, []);

  const press = () => {
    if (state === "listening") recognition.current?.stop();
    else if (state !== "thinking") listen();
  };

  const [latest, ...earlier] = turns;
  const current = latest?.reply;
  return (
    <div className="talk">
      <div className="stack">
        <h1>{t.talkTitle}</h1>
        <button type="button" className="speak" data-state={state} onClick={press} aria-disabled={state === "thinking"}>
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <rect x="24" y="8" width="16" height="28" rx="8" fill="currentColor" />
            <path d="M15 30a17 17 0 0 0 34 0M32 47v9" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
          </svg>
          <span className="label">{state === "listening" ? t.listening : state === "thinking" ? t.thinking : t.press}</span>
        </button>
        {hearing && <p className="heard" aria-hidden="true">{hearing}</p>}
        <p role="alert" className={notice ? "" : "sr"}>{notice}</p>

        <section ref={answer} className="panel answer" data-kind={current?.kind} aria-label={t.latest}>
          {latest && <p className="quiet">{t.you}: {latest.said}</p>}
          {/* When replies are spoken aloud, announcing them as well would make two voices talk at once. */}
          <div className="reply" aria-live={silent ? "polite" : "off"} aria-atomic="true">
            {current?.kind === "saved" && <Icon name="done" />}
            {current?.kind === "problem" && <Icon name="problem" />}
            <p key={latest?.id ?? 0}>{current?.text ?? greeting}</p>
          </div>
          {current?.confirmId && (
            <div className="row answers">
              <button type="button" className="primary" onClick={() => ask(t.yes, { actionId: current.confirmId })}>{t.yes}</button>
              <button type="button" onClick={() => ask(t.no, { actionId: current.confirmId })}>{t.no}</button>
            </div>
          )}
          {current?.options && (
            <div className="row answers">
              {current.options.map((option) => <button type="button" key={option} onClick={() => ask(option)}>{option}</button>)}
            </div>
          )}
          {!silent && current && (
            state === "speaking"
              ? <button type="button" className="plain" onClick={() => { stopSpeaking(); setState("idle"); }}>{t.stopSpeaking}</button>
              : <button type="button" className="plain" onClick={() => say(current, false)}>{t.repeat}</button>
          )}
        </section>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            const input = field.current!;
            if (busy.current) return;
            void ask(input.value);
            input.value = "";
          }}
        >
          <div className="field">
            <label htmlFor="typed">{t.typeLabel}</label>
            <div className="type">
              <input id="typed" ref={field} maxLength={500} autoComplete="off" enterKeyHint="send" />
              <button className="primary">{t.send}</button>
            </div>
          </div>
        </form>
      </div>

      <div className="stack">
        <section>
          <h2>{t.tryTitle}</h2>
          <ul className="examples">
            {t.examples.map((example) => (
              <li key={example}><button type="button" onClick={() => ask(example)}>{example}</button></li>
            ))}
          </ul>
        </section>
        {earlier.length > 0 && (
          <section>
            <h2>{t.conversation}</h2>
            <ol className="log">
              {earlier.map((turn) => (
                <li key={turn.id}>
                  <p className="quiet">{t.you}: {turn.said}</p>
                  <p>{t.app}: {turn.reply.text}</p>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </div>
  );
}

export function ReadAloud({ text, settings, t }: { text: string; settings: Settings; t: UiText }) {
  const [speaking, setSpeaking] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => stopSpeaking, []);
  return (
    <div>
      <button
        type="button"
        className="primary"
        onClick={() => {
          if (speaking) {
            stopSpeaking();
            return setSpeaking(false);
          }
          if (!canSpeak(settings.language)) return setNotice(t.noVoice);
          setSpeaking(true);
          speak(text, settings.language, settings.rate, () => setSpeaking(false));
        }}
      >
        {speaking ? t.stopSpeaking : t.readAloud}
      </button>
      <p role="status" className={notice ? "" : "sr"}>{notice}</p>
    </div>
  );
}
