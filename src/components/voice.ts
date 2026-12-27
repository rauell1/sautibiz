import type { Lang } from "@/lib/types";
import { appInfo, inApp, onPhone, phoneRecognition, phoneSpeak, screenReaderOn, tell } from "./phone";

/** Thin wrappers over the browser's own speech recognition and speech synthesis, or the phone's inside the Android app. */

export interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export function createRecognition(lang: Lang): Recognition | null {
  if (inApp()) return phoneRecognition(lang);
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  const Recognizer = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Recognizer) return null;
  const recognition = new Recognizer();
  recognition.lang = lang === "sw" ? "sw-KE" : "en-KE";
  recognition.interimResults = true;
  recognition.continuous = false;
  return recognition;
}

export interface Listening { /** Ends early and uses what was heard. */ stop: () => void; /** Ends and forgets it. */ abort: () => void }

/** Listens for one sentence. Returns null when this browser cannot listen at all. */
export function listenOnce(lang: Lang, on: { hearing: (text: string) => void; done: (heard: string, failed: string) => void }): Listening | null {
  const r = createRecognition(lang);
  if (!r) return null;
  let heard = "";
  let failed = "";
  let over = false;
  const finish = () => {
    if (over) return;
    over = true;
    on.done(heard.trim(), failed);
  };
  r.onresult = (event) => {
    if (over) return;
    heard = Array.from(event.results).map((result) => result[0].transcript).join(" ");
    on.hearing(heard);
  };
  r.onerror = (event) => { failed = event.error; };
  r.onend = finish;
  try {
    r.start();
  } catch {
    failed = "not-allowed";
    // Reported a moment later, like every other result.
    setTimeout(finish);
  }
  return { stop: () => r.stop(), abort: () => { over = true; r.abort(); } };
}

/** Why nothing was heard, in words the owner can act on. An empty text means they stopped it themselves. */
export function whyNotHeard(failed: string, t: { micBlocked: string; voiceOffline: string; voiceMissing: string; notHeard: string }): string {
  if (failed === "not-allowed" || failed === "service-not-allowed") return t.micBlocked;
  if (failed === "network") return t.voiceOffline;
  if (failed === "language-not-supported") return t.voiceMissing;
  return failed === "aborted" ? "" : t.notHeard;
}

function voiceFor(lang: Lang): SpeechSynthesisVoice | undefined {
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang));
  return voices.find((v) => /-KE/i.test(v.lang)) ?? voices[0];
}

/** False only when the device's voices are known and none speaks Kiswahili. */
export function canSpeak(lang: Lang): boolean {
  if (inApp()) return appInfo()?.voices[lang] !== false;
  if (!("speechSynthesis" in window)) return false;
  return lang === "en" || !speechSynthesis.getVoices().length || Boolean(voiceFor(lang));
}

/** Calls back when the device's list of voices is ready or changes. */
export function onVoices(check: () => void): () => void {
  if (inApp()) return onPhone((m) => { if (m.type === "app") check(); });
  if (!("speechSynthesis" in window)) return () => {};
  speechSynthesis.addEventListener("voiceschanged", check);
  return () => speechSynthesis.removeEventListener("voiceschanged", check);
}

// Goes up whenever speech starts or is stopped, so an interrupted reply can never report that it finished.
let speech = 0;

/** Speaks sentence by sentence, because some browsers cut off long passages. */
export function speak(text: string, lang: Lang, rate: number, done: () => void): void {
  if (!canSpeak(lang) || screenReaderOn()) return done();
  stopSpeaking();
  const mine = speech;
  if (inApp()) return phoneSpeak(text, lang, rate, () => { if (mine === speech) done(); });
  const sentences = text.split(/(?<=[.?!]["”]?)\s+/).filter(Boolean);
  const finish = () => {
    if (mine !== speech) return;
    speech += 1;
    done();
  };
  sentences.forEach((sentence, index) => {
    const utterance = new SpeechSynthesisUtterance(sentence);
    const voice = voiceFor(lang);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? (lang === "sw" ? "sw-KE" : "en-KE");
    utterance.rate = rate;
    utterance.onerror = finish;
    if (index === sentences.length - 1) utterance.onend = finish;
    speechSynthesis.speak(utterance);
  });
}

export function stopSpeaking(): void {
  speech += 1;
  if (inApp()) tell({ type: "hush" });
  else if ("speechSynthesis" in window) speechSynthesis.cancel();
}

let audio: AudioContext | undefined;

/** A short tone, so people who cannot see the button know when listening starts and stops. */
export function tone(kind: "start" | "stop"): void {
  try {
    audio ??= new AudioContext();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = kind === "start" ? 880 : 520;
    gain.gain.setValueAtTime(0.12, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.15);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + 0.15);
    // The app vibrates by itself, also when the button on the home screen was pressed.
    if (!inApp()) navigator.vibrate?.(kind === "start" ? 40 : 20);
  } catch {
    // A missing tone must never stop someone from speaking.
  }
}
