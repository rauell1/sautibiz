"use client";

import { undoAction } from "@/app/actions";
import type { UiText } from "@/lib/ui";
import { ActionForm, ConfirmButton } from "./forms";

export function UndoForm({ id, t, about }: { id: string; t: UiText; about: string }) {
  return (
    <ActionForm action={undoAction} className="">
      {() => (
        <>
          <input type="hidden" name="id" value={id} />
          <ConfirmButton ask={t.undoAsk} label={`${t.undo}: ${about}`}>{t.undo}</ConfirmButton>
        </>
      )}
    </ActionForm>
  );
}
