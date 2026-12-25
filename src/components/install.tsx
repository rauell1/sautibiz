"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Lang } from "@/lib/types";
import { ui } from "@/lib/ui";
import { canSpeak, speak, stopSpeaking } from "./voice";

interface InstallPrompt extends Event { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> }
declare global { interface Window { installPrompt?: InstallPrompt } }

const watch = (changed: () => void) => {
  window.addEventListener("installoffer", changed);
  return () => window.removeEventListener("installoffer", changed);
};
const never = () => () => {};
const isApple = () => /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Puts SautiBiz on the home screen: one button where the browser allows it, and steps to follow where it does not. */
export function Install({ lang, rate = 1, id, className, children }: { lang: Lang; rate?: number; id?: string; className?: string; children: ReactNode }) {
  const t = ui(lang);
  const offer = useSyncExternalStore(watch, () => window.installPrompt, () => undefined);
  const apple = useSyncExternalStore(never, isApple, () => false);
  const [done, setDone] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const installed = () => setDone(true);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("appinstalled", installed);
      stopSpeaking();
    };
  }, []);

  const install = async () => {
    const { outcome } = await offer!.prompt();
    if (outcome === "accepted") setDone(true);
    // An offer works once. The browser may make another, and until then the steps are shown.
    window.installPrompt = undefined;
    window.dispatchEvent(new Event("installoffer"));
  };
  const steps = apple ? t.installApple : t.installMenu;
  const hear = () => {
    if (speaking) {
      stopSpeaking();
      return setSpeaking(false);
    }
    if (!canSpeak(lang)) return setNotice(t.noVoice);
    setSpeaking(true);
    speak(steps.join(" "), lang, rate, () => setSpeaking(false));
  };
  return (
    <section id={id} className={`install ${className ?? ""}`}>
      {children}
      <p>{t.installText}</p>
      <p role="status" className={done || notice ? "" : "sr"}>{done ? t.installDone : notice}</p>
      {done ? null : offer ? (
        <button type="button" className="primary big" onClick={install}>{t.install}</button>
      ) : (
        <>
          <ol>{steps.map((step) => <li key={step}>{step}</li>)}</ol>
          <button type="button" onClick={hear}>{speaking ? t.stopSpeaking : t.installHear}</button>
        </>
      )}
    </section>
  );
}
