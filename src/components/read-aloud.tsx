"use client";

import { useEffect, useState } from "react";
import type { Settings } from "@/lib/types";
import type { UiText } from "@/lib/ui";
import { screenReaderOn } from "./phone";
import { canSpeak, onVoices, speak, stopSpeaking } from "./voice";

export function ReadAloud({ text, settings, t }: { text: string; settings: Settings; t: UiText }) {
  const [speaking, setSpeaking] = useState(false);
  const [notice, setNotice] = useState("");
  const [reader, setReader] = useState(false);
  useEffect(() => {
    const check = () => setReader(screenReaderOn());
    check();
    const off = onVoices(check);
    return () => { off(); stopSpeaking(); };
  }, []);
  // TalkBack reads the page itself.
  if (reader) return null;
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
