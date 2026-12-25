"use client";

import { debtAction, paymentAction } from "@/app/actions";
import type { UiText } from "@/lib/ui";
import { ActionForm, Field, Submit } from "./forms";

export function DebtForm({ t }: { t: UiText }) {
  return (
    <ActionForm action={debtAction}>
      {(state, pending) => (
        <>
          <Field name="customer" label={t.customer} state={state} autoComplete="off" />
          <Field name="amount" label={t.amount} inputMode="decimal" state={state} />
          <Field name="note" label={t.whatFor} hint={t.optional} state={state} />
          <Submit pending={pending}>{t.save}</Submit>
        </>
      )}
    </ActionForm>
  );
}

export function PaymentForm({ t, id, owed }: { t: UiText; id: string; owed: number }) {
  return (
    <ActionForm action={paymentAction}>
      {(state, pending) => (
        <>
          <input type="hidden" name="id" value={id} />
          <Field id={`amount-${id}`} name="amount" label={t.amountPaid} inputMode="decimal" defaultValue={String(owed)} state={state} />
          <Submit pending={pending}>{t.savePayment}</Submit>
        </>
      )}
    </ActionForm>
  );
}
