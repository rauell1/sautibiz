"use client";

import { practiceAction, replyAction } from "@/app/actions";
import { fill, type UiText } from "@/lib/ui";
import { ActionForm, Field, Submit } from "./forms";

export function ReplyForm({ t, id, name, draft }: { t: UiText; id: string; name: string; draft: string }) {
  return (
    <ActionForm action={replyAction}>
      {(state, pending) => (
        <>
          <input type="hidden" name="id" value={id} />
          <Field id={`reply-${id}`} name="reply" label={fill(t.yourReply, { name })} defaultValue={draft} state={state} multiline />
          <div className="row">
            <Submit pending={pending}>{t.sendReply}</Submit>
            <button name="do" value="dismiss">{t.dismiss}</button>
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function PracticeForm({ t }: { t: UiText }) {
  return (
    <ActionForm action={practiceAction}>
      {(state, pending) => (
        <>
          <p>{t.practiceHint}</p>
          <Field name="body" label={t.practiceField} state={state} />
          <Submit pending={pending} className="">{t.practiceSend}</Submit>
        </>
      )}
    </ActionForm>
  );
}
