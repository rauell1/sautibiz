"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "./icon";

const watch = (changed: () => void) => {
  window.addEventListener("online", changed);
  window.addEventListener("offline", changed);
  return () => {
    window.removeEventListener("online", changed);
    window.removeEventListener("offline", changed);
  };
};

/** Says so when the internet goes away. The status is always on the page, so screen readers announce the change. */
export function Connection({ text }: { text: string }) {
  const online = useSyncExternalStore(watch, () => navigator.onLine, () => true);
  return (
    <>
      <div role="status">{!online && <div className="notice"><p><strong>{text}</strong></p></div>}</div>
      {/* Fetched early, because it is needed at the moment when nothing can be fetched. */}
      <span hidden><Icon name="problem" /></span>
    </>
  );
}
