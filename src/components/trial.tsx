"use client";

import { useEffect, useRef, useState } from "react";
import { createTrial, type TrialReply } from "@/lib/trial";
import type { Lang } from "@/lib/types";
import { front, ui } from "@/lib/ui";
import { Icon } from "./icon";
import { screenReaderOn } from "./phone";
import { SpeakSurface, type SpeakState } from "./speak-button";
import { canSpeak, listenOnce, speak, stopSpeaking, tone, whyNotHeard, type Listening } from "./voice";
import { Wave } from "./wave";

/** The working speak button on the home page. Everything stays in the browser. */
export function Trial({ lang }: { lang: Lang }) {
  const t = front(lang);
  const words = ui(lang);
  const [state, setState] = useState<SpeakState>("idle");
  const [open, setOpen] = useState(false);
  const [hearing, setHearing] = useState("");
  const [notice, setNotice] = useState("");
  const [turn, setTurn] = useState<{ id: number; said: string; reply: TrialReply; aloud: boolean } | null>(null);
  const reply = useRef<ReturnType<typeof createTrial>>(null);
  const listening = useRef<Listening | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const pressed = useRef(false);

  useEffect(() => () => { listening.current?.abort(); stopSpeaking(); }, []);
  useEffect(() => {
    if (open) panel.current?.scrollIntoView({ block: "nearest" });
    // The Yes or No that was pressed is gone now, so focus needs a new place.
    if (pressed.current && document.activeElement === document.body) button.current?.focus({ preventScroll: true });
    pressed.current = false;
  }, [open, turn]);

  const ask = (said: string, byVoice: boolean) => {
    if (!said.trim()) return;
    listening.current?.abort();
    listening.current = null;
    reply.current ??= createTrial(lang);
    const answer = reply.current(said.slice(0, 300));
    const aloud = byVoice && canSpeak(lang) && !screenReaderOn();
    setHearing("");
    setNotice("");
    setOpen(true);
    setTurn((last) => ({ id: (last?.id ?? 0) + 1, said, reply: answer, aloud }));
    const next = () => {
      setState("idle");
      if (byVoice && answer.expectsAnswer && !screenReaderOn()) listen();
    };
    if (!aloud) {
      stopSpeaking();
      return next();
    }
    setState("speaking");
    speak(answer.aloud ?? answer.text, lang, 1, next);
  };

  const listen = () => {
    stopSpeaking();
    setOpen(true);
    setHearing("");
    listening.current?.abort();
    listening.current = listenOnce(lang, {
      hearing: setHearing,
      done: (heard, failed) => {
        listening.current = null;
        tone("stop");
        if (heard) return ask(heard, true);
        setState("idle");
        setNotice(whyNotHeard(failed, words));
      },
    });
    if (!listening.current) {
      setNotice(words.noMic);
      return void setTimeout(() => field.current?.focus());
    }
    setNotice("");
    tone("start");
    setState("listening");
  };

  const choose = (text: string) => {
    pressed.current = true;
    ask(text, Boolean(turn?.aloud));
  };
  const current = turn?.reply;
  return (
    <div className="trial">
      <SpeakSurface
        button={button}
        state={state}
        label={state === "listening" ? words.listening : t.press}
        hint={state === "listening" ? undefined : t.pressHint}
        onPress={() => (state === "listening" ? listening.current?.stop() : listen())}
      />
      <p className="sr" role="alert">{notice}</p>
      {open && (
        <section ref={panel} aria-label={t.trialTitle} className="trial-talk">
          <div className="inner stack">
            {(hearing || turn) && <div className="said"><Wave text={hearing || turn!.said} /><p><span className="sr">{words.you}: </span>{hearing || turn!.said}</p></div>}
            <div className="reply" aria-live={turn?.aloud ? "off" : "polite"} aria-atomic="true">
              {current?.kind === "saved" ? <Icon name="done" /> : <Wave text={current?.text ?? t.trialStart} />}
              <p key={turn?.id}>{current?.text ?? t.trialStart}</p>
            </div>
            {current?.confirm && (
              <div className="row answers">
                <button type="button" className="primary" onClick={() => choose(words.yes)}>{words.yes}</button>
                <button type="button" onClick={() => choose(words.no)}>{words.no}</button>
              </div>
            )}
            {current?.options && (
              <div className="row answers" data-short>
                {current.options.map((option) => <button type="button" key={option} onClick={() => choose(option)}>{option}</button>)}
              </div>
            )}
            {state === "speaking" && current?.expectsAnswer && <p className="note">{words.willListen}</p>}
            {notice && <p className="note" aria-hidden="true">{notice}</p>}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                ask(field.current!.value, false);
                field.current!.value = "";
              }}
            >
              <label htmlFor="trial-text">{words.typeLabel}</label>
              <div className="type">
                <input id="trial-text" ref={field} maxLength={300} autoComplete="off" enterKeyHint="send" />
                <button className="primary">{words.send}</button>
              </div>
            </form>
            <p className="quiet">{t.trialHint}</p>
          </div>
        </section>
      )}
    </div>
  );
}
