"use client";

import { useEffect, useState } from "react";
import type { Settings } from "@/lib/types";
import type { UiText } from "@/lib/ui";
import { canSpeak, speak, stopSpeaking } from "./voice";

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
