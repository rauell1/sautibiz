"use client";

import { settingsAction } from "@/app/actions";
import type { Settings } from "@/lib/types";
import type { UiText } from "@/lib/ui";
import { ActionForm, Submit } from "./forms";

export function SettingsForm({ t, settings }: { t: UiText; settings: Settings }) {
  // The key makes each control start again from what was saved.
  const check = (name: keyof Settings, label: string, hint: string) => (
    <label className="check" key={`${name}-${settings[name]}`}>
      <input type="checkbox" name={name} defaultChecked={Boolean(settings[name])} />
      <span><strong>{label}</strong>{hint}</span>
    </label>
  );
  const choice = (name: keyof Settings, label: string, options: Record<string, string>) => (
    <fieldset key={`${name}-${settings[name]}`}>
      <legend>{label}</legend>
      <div className="choices">
        {Object.entries(options).map(([value, text]) => (
          <label className="check" key={value}>
            <input type="radio" name={name} value={value} defaultChecked={String(settings[name]) === value} /> {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
  return (
    <ActionForm action={settingsAction}>
      {(_, pending) => (
        <>
          <section className="panel">{choice("language", t.language, { en: "English", sw: "Kiswahili" })}</section>
          <section className="panel">
            <h2>{t.voice}</h2>
            {check("speak", t.speak, t.speakHint)}
            {check("handsFree", t.handsFree, t.handsFreeHint)}
            {/* Object keys such as "1" sort first, so the order is given here. */}
            <fieldset key={`rate-${settings.rate}`}>
              <legend>{t.rate}</legend>
              <div className="choices">
                {["0.75", "1", "1.25", "1.6"].map((value) => (
                  <label className="check" key={value}>
                    <input type="radio" name="rate" value={value} defaultChecked={String(settings.rate) === value} /> {t.rates[value]}
                  </label>
                ))}
              </div>
            </fieldset>
          </section>
          <section className="panel stack">
            <h2>{t.display}</h2>
            {choice("textSize", t.textSize, t.sizes)}
            {choice("theme", t.theme, t.themes)}
          </section>
          <section className="panel">
            <h2>{t.safety}</h2>
            {check("confirm", t.confirm, t.confirmHint)}
            {check("autoReply", t.autoReply, t.autoReplyHint)}
          </section>
          <Submit pending={pending}>{t.save}</Submit>
        </>
      )}
    </ActionForm>
  );
}
