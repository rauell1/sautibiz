import { useSyncExternalStore } from "react";

/* The parts of next/navigation that the shop screens use, for the shop on the phone, which has no server. */

const changed = new EventTarget();
const follow = (on: () => void) => {
  changed.addEventListener("path", on);
  window.addEventListener("popstate", on);
  return () => {
    changed.removeEventListener("path", on);
    window.removeEventListener("popstate", on);
  };
};

export const usePathname = () => useSyncExternalStore(follow, () => window.location.pathname);

export function go(href: string): void {
  window.history.pushState(null, "", href);
  window.scrollTo(0, 0);
  changed.dispatchEvent(new Event("path"));
}

export const onRefresh = (work: () => void) => {
  changed.addEventListener("refresh", work);
  return () => changed.removeEventListener("refresh", work);
};
const router = { refresh: () => { changed.dispatchEvent(new Event("refresh")); } };
export const useRouter = () => router;

/** Next.js throws to open another page. Nothing here does. */
export const unstable_rethrow = (_error: unknown): void => {};
