"use client";

import { logInAction, signUpAction } from "@/app/actions";
import { ActionForm, Field, Submit } from "./forms";

export function LogInForm() {
  return (
    <ActionForm action={logInAction}>
      {(state, pending) => (
        <>
          <Field name="login" label="Phone number or email" autoComplete="username" state={state} />
          <Field name="password" label="Password" type="password" autoComplete="current-password" state={state} />
          <Submit pending={pending}>Sign in</Submit>
        </>
      )}
    </ActionForm>
  );
}

export function SignUpForm() {
  return (
    <ActionForm action={signUpAction}>
      {(state, pending) => (
        <>
          <Field name="shop" label="Shop name" autoComplete="organization" state={state} />
          <Field name="owner" label="Your name" autoComplete="given-name" state={state} />
          <Field name="login" label="Phone number or email" hint="You use this to sign in." autoComplete="username" state={state} />
          <Field name="password" label="Password" hint="At least 8 characters." type="password" autoComplete="new-password" state={state} />
          <fieldset>
            <legend>Language</legend>
            <label className="check"><input type="radio" name="language" value="en" defaultChecked={state.values?.language !== "sw"} /> English</label>
            <label className="check" lang="sw"><input type="radio" name="language" value="sw" defaultChecked={state.values?.language === "sw"} /> Kiswahili</label>
          </fieldset>
          <label className="check">
            <input type="checkbox" name="screenReader" defaultChecked={state.values?.screenReader === "on"} />
            <span><strong>I use a screen reader</strong>Your screen reader will read the replies, so SautiBiz stays quiet.</span>
          </label>
          <Submit pending={pending}>Create shop</Submit>
        </>
      )}
    </ActionForm>
  );
}
