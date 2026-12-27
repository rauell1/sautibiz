"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { useAssistant } from "./assistant";
import { Icon } from "./icon";
import { SpeakSurface } from "./speak-button";
import { Wave } from "./wave";

export function SpeakButton() {
  const { t, state, press, button } = useAssistant();
  const label = state === "listening" ? t.listening : state === "thinking" ? t.thinking : t.press;
  return <SpeakSurface state={state} label={label} onPress={press} button={button} />;
}

/** The owner's own words, on the right as in any chat. */
export const Said = ({ who, text }: { who: string; text: string }) => (
  <div className="said"><Wave text={text} /><p><span className="sr">{who}: </span>{text}</p></div>
);

/** What was heard, the reply, and the buttons that answer it. */
function Reply({ empty, live }: { empty?: string; live?: "polite" | "off" }) {
  const { t, turns, state, willListen, silent, onPhone, answer, repeat, hush } = useAssistant();
  const latest = turns[0];
  const current = latest?.reply;
  return (
    <>
      {latest && <Said who={t.you} text={latest.said} />}
      <div className="reply" aria-live={live} aria-atomic={live && "true"}>
        {current?.kind === "saved" ? <Icon name={onPhone ? "history" : "done"} /> : current?.kind === "problem" ? <Icon name="problem" /> : <Wave text={current?.text ?? empty ?? ""} />}
        <p key={latest?.id ?? 0}>{current?.text ?? empty}</p>
      </div>
      {current?.confirmId && (
        <div className="row answers">
          <button type="button" className="primary" onClick={() => answer(t.yes, current.confirmId)}>{t.yes}</button>
          <button type="button" onClick={() => answer(t.no, current.confirmId)}>{t.no}</button>
        </div>
      )}
      {current?.options && (
        <div className="row answers" data-short={current.options.every((o) => o.length < 4) || undefined}>
          {current.options.map((option) => <button type="button" key={option} onClick={() => answer(option)}>{option}</button>)}
        </div>
      )}
      {!silent && current && (
        <button type="button" className="plain" onClick={state === "speaking" ? hush : repeat}>
          {state === "speaking" ? t.stopSpeaking : t.repeat}
        </button>
      )}
      {/* Below the buttons, so they stay where they are when it goes away. */}
      {willListen && <p className="note">{t.willListen}</p>}
    </>
  );
}

function TypeForm() {
  const { t, field, state, ask } = useAssistant();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const input = field.current!;
        if (state === "thinking") return;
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
  );
}

/** The yellow button on every page except Talk, which has its own larger one. Replies open above it. */
export function Dock() {
  const { t, turns, hearing, notice, silent, open, dismiss, state, button } = useAssistant();
  const path = usePathname();
  const sheet = useRef<HTMLDivElement>(null);
  // A new reply is read from its beginning.
  useEffect(() => { sheet.current?.scrollTo(0, 0); }, [turns]);
  if (path === "/app") return null;
  const close = () => {
    dismiss();
    button.current?.focus();
  };
  const showing = open && (turns.length > 0 || hearing || notice || state === "thinking");
  return (
    <section className="dock" aria-label={t.talkTitle} onKeyDown={(e) => { if (e.key === "Escape" && open) close(); }}>
      {/* When replies are spoken aloud, announcing them as well would make two voices talk at once. */}
      <p className="sr" aria-live="polite" aria-atomic="true">{open && silent && turns[0] ? <span key={turns[0].id}>{turns[0].reply.text}</span> : ""}</p>
      <p className="sr" role="alert">{open ? notice : ""}</p>
      <SpeakButton />
      {showing && (
        <div ref={sheet} className="sheet-up">
          <button type="button" className="plain close" onClick={close}>{t.closeReply}</button>
          <div className="answer" data-kind={turns[0]?.reply.kind}>
            {hearing ? <p className="reply" aria-hidden="true">{hearing}</p> : turns.length > 0 && <Reply />}
          </div>
          {notice && <p aria-hidden="true">{notice}</p>}
          <TypeForm />
        </div>
      )}
    </section>
  );
}

export function Talk({ greeting, today, isNew }: { greeting: string; today: ReactNode; isNew: boolean }) {
  const { t, turns, hearing, notice, silent, ask } = useAssistant();
  const answer = useRef<HTMLElement>(null);
  const [latest, ...earlier] = turns;

  // On a small screen the Yes and No buttons could otherwise land below the fold. Focus does not move.
  useEffect(() => {
    const panel = answer.current;
    if (!latest || !panel) return;
    // With large text a reply can be longer than the screen. Then it is shown from its beginning.
    panel.scrollIntoView({ block: panel.offsetHeight > window.innerHeight * 0.6 ? "start" : "nearest" });
  }, [latest]);

  const welcome = isNew && !latest;
  return (
    <div className="talk">
      <div className="conversation stack">
        <h1 className={welcome ? "" : "sr"}>{welcome ? t.newTitle : t.talkTitle}</h1>
        <SpeakButton />
        {hearing && <div className="said" aria-hidden="true"><Wave text={hearing} /><p>{hearing}</p></div>}
        <p role="alert" className={notice ? "note" : "sr"}>{notice}</p>

        <section ref={answer} className="answer" data-kind={latest?.reply.kind} aria-label={t.latest}>
          <Reply empty={isNew ? t.newHint : greeting} live={silent ? "polite" : "off"} />
          {welcome && (
            <div className="row">
              <button type="button" className="primary big" onClick={() => ask(t.setupAsk, { byVoice: !silent })}>{t.newStart}</button>
              <Link className="button plain" href="/app/stock">{t.newTyping}</Link>
            </div>
          )}
        </section>
        <TypeForm />
        {!isNew && (
          <section>
            <h2>{t.tryTitle}</h2>
            <ul className="examples">
              {t.examples.map((example) => (
                <li key={example}><button type="button" onClick={() => ask(example)}>{example}</button></li>
              ))}
            </ul>
          </section>
        )}
        {earlier.length > 0 && (
          <section>
            <h2>{t.conversation}</h2>
            <ol className="log">
              {earlier.map((turn) => (
                <li key={turn.id}>
                  <Said who={t.you} text={turn.said} />
                  <p><span className="sr">{t.app}: </span>{turn.reply.text}</p>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
      {!isNew && today}
    </div>
  );
}

/** Says something for the owner: "How is my shop today?", or "Set up my shop". */
export function AskButton({ text, children, className, byVoice }: { text: string; children: ReactNode; className?: string; byVoice?: boolean }) {
  const { ask, silent } = useAssistant();
  return <button type="button" className={className} onClick={() => ask(text, { byVoice: byVoice && !silent })}>{children}</button>;
}

/** Starts a sale or a delivery of one product. The app then asks how many. */
export function QuickButtons({ id, name, inStock }: { id: string; name: string; inStock: boolean }) {
  const { t, ask } = useAssistant();
  const button = (what: "sale" | "stock", label: string) => (
    <button type="button" onClick={() => ask(`${label} ${name}`, { quick: { do: what, productId: id } })}>
      {label}<span className="sr">: {name}</span>
    </button>
  );
  return <div className="quick">{inStock && button("sale", t.soldOne)}{button("stock", t.addStock)}</div>;
}
