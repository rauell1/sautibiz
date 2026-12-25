import debts from "@/art/icon-debts.webp";
import done from "@/art/icon-done.webp";
import history from "@/art/icon-history.webp";
import messages from "@/art/icon-messages.webp";
import problem from "@/art/icon-problem.webp";
import reports from "@/art/icon-reports.webp";
import settings from "@/art/icon-settings.webp";
import stock from "@/art/icon-stock.webp";
import talk from "@/art/icon-talk.webp";
import { Art } from "./art";

const ART = { debts, done, history, messages, problem, reports, settings, stock, talk };

const PATHS = {
  talk: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21",
  stock: "M4 8l8-4 8 4v8l-8 4-8-4ZM4 8l8 4 8-4M12 12v8",
  debts: "M6 3h11a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2V4ZM5 19a2 2 0 0 1 2-2h12M9 8h6M9 12h4",
  reports: "M5 20V11M12 20V4M19 20v-6",
  messages: "M4 5h16v11H10l-5 4v-4H4Z",
  history: "M12 8v4.5l3 2M4.5 9A8 8 0 1 1 4 12M4 5v4h4",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5",
  done: "M5 12.5l4.5 4.5L19 7.5",
  problem: "M12 7v6M12 16.5v.5M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
} as const;

/**
 * Always decorative: every icon sits next to words that say the same thing.
 * The 3D picture gives way to a plain line drawing in the highest contrast colours.
 */
export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <span className="icon">
      <Art src={ART[name]} className="art" eager />
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d={PATHS[name]} />
      </svg>
    </span>
  );
}
