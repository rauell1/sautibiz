"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import type { FormState } from "@/app/actions";
import { ui } from "@/lib/ui";

type Action = (state: FormState, form: FormData) => Promise<FormState>;

const PATIENCE = 20_000;

/** Without this, a lost connection would replace the whole page with an error, or leave the button silent for ever. */
const answered = (action: Action): Action => async (state, form) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([action(state, form), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("too slow")), PATIENCE); })]);
  } catch (error) {
    // Next.js uses errors to open another page.
    unstable_rethrow(error);
    const values = Object.fromEntries([...form].filter((entry): entry is [string, string] => typeof entry[1] === "string" && !/password|current|next/i.test(entry[0])));
    return { message: ui(document.documentElement.lang === "sw" ? "sw" : "en").offline, values };
  } finally {
    clearTimeout(timer);
  }
};

/** A form that announces its result, and moves to the first mistake when there is one. */
export function ActionForm({
  action,
  children,
  className = "stack",
}: {
  action: Action;
  children: (state: FormState, pending: boolean) => ReactNode;
  className?: string;
}) {
  const [state, run, pending] = useActionState(answered(action), {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.errors) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);
  return (
    <form ref={form} action={run} className={className} noValidate aria-busy={pending}>
      {children(state, pending)}
      <p role="status" className={state.message ? (state.ok ? "good" : "bad") : "sr"}>{pending ? "" : state.message}</p>
    </form>
  );
}

export function Field({
  name, label, hint, state, id = name, defaultValue, multiline, ...input
}: {
  name: string;
  label: string;
  hint?: string;
  state: FormState;
  id?: string;
  defaultValue?: string;
  multiline?: boolean;
  type?: string;
  inputMode?: "decimal" | "numeric" | "text" | "email";
  autoComplete?: string;
  required?: boolean;
}) {
  const error = state.errors?.[name];
  const shared = {
    id, name,
    defaultValue: state.ok ? defaultValue : (state.values?.[name] ?? defaultValue),
    "aria-invalid": error ? true : undefined,
    "aria-describedby": [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined,
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && <p id={`${id}-hint`} className="hint quiet">{hint}</p>}
      {multiline ? <textarea rows={3} {...shared} /> : <input {...shared} {...input} />}
      {error && <p id={`${id}-error`} className="error bad">{error}</p>}
    </div>
  );
}

/** aria-disabled keeps keyboard focus in place while saving, which `disabled` would lose. */
export function Submit({ pending, children, className = "primary" }: { pending: boolean; children: ReactNode; className?: string }) {
  return (
    <button className={className} aria-disabled={pending} onClick={(e) => pending && e.preventDefault()}>
      {children}
    </button>
  );
}

/** A button that asks first, using the browser's own dialog, which every screen reader knows. */
export function ConfirmButton({ ask, label, children, className }: { ask: string; label?: string; children: ReactNode; className?: string }) {
  return (
    <button className={className} aria-label={label} onClick={(e) => { if (!window.confirm(ask)) e.preventDefault(); }}>
      {children}
    </button>
  );
}
