"use client";

import { signOutAction } from "@/app/actions";
import { ActionForm, Submit } from "./forms";

/** The way out of a shop. */
export function LeaveForm({ text }: { text: string }) {
  return (
    <ActionForm action={async () => { await signOutAction(); return {}; }} className="leave">
      {(_, pending) => <Submit pending={pending} className="">{text}</Submit>}
    </ActionForm>
  );
}
