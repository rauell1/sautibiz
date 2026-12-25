"use client";

import { deleteShopAction, passwordAction, recoveryAction } from "@/app/actions";
import type { UiText } from "@/lib/ui";
import { ActionForm, ConfirmButton, Field, Submit } from "./forms";

/** The owner's account. Each change asks for the password, in case somebody else is holding the phone. */
export function AccountSettings({ t, hasRecovery }: { t: UiText; hasRecovery: boolean }) {
  return (
    <>
      <section className="panel" id="recovery">
        <h2>{t.recovery}</h2>
        <p>{hasRecovery ? t.recoveryHave : t.recoveryNone}</p>
        <ActionForm action={recoveryAction}>
          {(state, pending) => (
            <>
              <Field id="recovery-password" name="password" label={t.password} type="password" autoComplete="current-password" state={state} />
              <Submit pending={pending} className="">{hasRecovery ? t.recoveryAgain : t.recoveryMake}</Submit>
            </>
          )}
        </ActionForm>
      </section>
      <section className="panel">
        <h2>{t.changePassword}</h2>
        <ActionForm action={passwordAction}>
          {(state, pending) => (
            <>
              <Field name="current" label={t.currentPassword} type="password" autoComplete="current-password" state={state} />
              <Field name="next" label={t.newPassword} hint={t.newPasswordHint} type="password" autoComplete="new-password" state={state} />
              <Submit pending={pending} className="">{t.changePassword}</Submit>
            </>
          )}
        </ActionForm>
      </section>
      <section className="panel">
        <h2>{t.deleteShop}</h2>
        <p>{t.deleteHint}</p>
        <ActionForm action={deleteShopAction}>
          {(state) => (
            <>
              <Field id="delete-password" name="password" label={t.password} type="password" autoComplete="current-password" state={state} />
              <ConfirmButton ask={t.deleteAsk} className="danger">{t.deleteShop}</ConfirmButton>
            </>
          )}
        </ActionForm>
      </section>
    </>
  );
}
