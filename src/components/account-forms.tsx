"use client";

import { logInAction, resetAction, signUpAction } from "@/app/actions";
import type { Lang } from "@/lib/types";
import { front } from "@/lib/ui";
import { ActionForm, Field, Submit } from "./forms";

export function LogInForm({ lang }: { lang: Lang }) {
  const t = front(lang);
  return (
    <ActionForm action={logInAction}>
      {(state, pending) => (
        <>
          <input type="hidden" name="language" value={lang} />
          <Field name="login" label={t.login} autoComplete="username" state={state} />
          <Field name="password" label={t.password} type="password" autoComplete="current-password" state={state} />
          <Submit pending={pending}>{t.signIn}</Submit>
        </>
      )}
    </ActionForm>
  );
}

export function ResetForm({ lang }: { lang: Lang }) {
  const t = front(lang);
  return (
    <ActionForm action={resetAction}>
      {(state, pending) => (
        <>
          <input type="hidden" name="language" value={lang} />
          <Field name="login" label={t.login} autoComplete="username" state={state} />
          <Field name="code" label={t.code} hint={t.codeHint} inputMode="numeric" autoComplete="off" state={state} />
          <Field name="password" label={t.newPassword} hint={t.passwordHint} type="password" autoComplete="new-password" state={state} />
          <Submit pending={pending}>{t.resetButton}</Submit>
        </>
      )}
    </ActionForm>
  );
}

export function SignUpForm({ lang }: { lang: Lang }) {
  const t = front(lang);
  return (
    <ActionForm action={signUpAction}>
      {(state, pending) => (
        <>
          <Field name="shop" label={t.shop} autoComplete="organization" state={state} />
          <Field name="owner" label={t.owner} autoComplete="given-name" state={state} />
          <Field name="login" label={t.login} hint={t.loginHint} autoComplete="username" state={state} />
          <Field name="password" label={t.password} hint={t.passwordHint} type="password" autoComplete="new-password" state={state} />
          <fieldset>
            <legend>{t.language}</legend>
            <div className="choices">
            <label className="check" lang="en"><input type="radio" name="language" value="en" defaultChecked={(state.values?.language ?? lang) !== "sw"} /> English</label>
            <label className="check" lang="sw"><input type="radio" name="language" value="sw" defaultChecked={(state.values?.language ?? lang) === "sw"} /> Kiswahili</label>
            </div>
          </fieldset>
          <label className="check">
            <input type="checkbox" name="screenReader" defaultChecked={state.values?.screenReader === "on"} />
            <span><strong>{t.screenReader}</strong>{t.screenReaderHint}</span>
          </label>
          <Submit pending={pending}>{t.createButton}</Submit>
        </>
      )}
    </ActionForm>
  );
}
