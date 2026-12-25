import type { ReactNode, RefObject } from "react";
import mic from "@/art/mic.webp";
import { Art } from "./art";

export type SpeakState = "idle" | "listening" | "thinking" | "speaking";

/** The yellow paving in front of the shop. Wherever it appears, it means "speak here". */
export function SpeakSurface({ state, label, hint, onPress, button }: {
  state: SpeakState; label: string; hint?: ReactNode; onPress: () => void; button?: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <button ref={button} type="button" className="speak" data-state={state} onClick={onPress} aria-disabled={state === "thinking"}>
      <span className="mic">
        <Art src={mic} className="art" eager />
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <rect x="24" y="8" width="16" height="28" rx="8" fill="currentColor" />
          <path d="M15 30a17 17 0 0 0 34 0M32 47v9" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
        </svg>
      </span>
      <span className="label">{label}{hint && <small>{hint}</small>}</span>
    </button>
  );
}
