import { respond } from "@/lib/assistant";
import type { Database } from "@/lib/db";
import { speaker } from "@/lib/say";
import { voidTransaction } from "@/lib/shop";
import { loadSnapshot } from "@/lib/snapshot";
import { syncChanges, type Change } from "@/lib/sync";
import type { AssistantReply, Business } from "@/lib/types";
import type { Saved, Waiting } from "./store";

export interface Ask { text: string; requestId?: string; actionId?: string; quick?: { do: "sale" | "stock"; productId: string } }

export interface OfflineShop {
  db: Database;
  business: Business;
  ask: (input: Ask) => Promise<AssistantReply>;
  undo: (id: string) => Promise<void>;
}

/** The question without its last sentence, "Shall I save it?". */
const withoutAsking = (question: string) => question.replace(/\s*[^.!?]*\?$/, "");

/**
 * The shop on the phone: the server's own assistant with a database of its own, filled from the last copy
 * and from what is still waiting. `keep` must have stored a change before the owner hears that it is kept.
 */
export async function openOfflineShop(db: Database, saved: Saved, waiting: Change[], keep: (changes: Waiting[]) => Promise<unknown>): Promise<OfflineShop> {
  const { business } = saved.snapshot;
  await loadSnapshot(db, saved.snapshot);
  // An "answer" is about a question that only the server knows.
  await syncChanges(db, business, { sentAt: new Date().toISOString(), changes: waiting.filter((c) => c.command.do !== "answer") });
  const say = speaker(business.settings.language, business.currency);
  const known = new Set((await db.query<{ id: string }>("select id from actions")).map((r) => r.id));
  let last = Math.max(saved.savedAt, ...waiting.map((c) => Date.parse(c.at)));

  /** A phone that restarted without internet can believe it is years ago. Nothing happened before the copy was made. */
  const now = () => new Date((last = Math.max(last, Date.now()))).toISOString();

  const collect = async (): Promise<Waiting[]> => {
    const done = await db.query<{ id: string; request_id: string | null; command: Change["command"]; question: AssistantReply }>(
      `select id, request_id, command, question from actions
       where status = 'done' and command->>'do' not in ('ask', 'setup', 'send') order by settled_at`,
    );
    return done.filter((a) => !known.has(a.id)).map((a) => ({
      id: a.id, at: now(), requestId: a.request_id ?? undefined, command: a.command, about: withoutAsking(a.question.text),
    }));
  };

  return {
    db, business,
    async ask(input) {
      const reply = await respond(db, business, input, true);
      const changes = await collect();
      if (changes.length) {
        await keep(changes);
        for (const c of changes) known.add(c.id);
      }
      // Messages live on the server.
      return reply.text === say.noMessages() ? { ...reply, text: say.needsInternet(), kind: "problem" } : reply;
    },
    async undo(id) {
      await db.transaction((tx) => voidTransaction(tx, business.id, id));
      await keep([{ id: crypto.randomUUID(), at: now(), command: { do: "undo", transactionId: id }, about: say.undoAbout() }]);
    },
  };
}
