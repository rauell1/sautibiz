"use client";

import { saveProductAction } from "@/app/actions";
import type { Product } from "@/lib/types";
import type { UiText } from "@/lib/ui";
import { ActionForm, Field, Submit } from "./forms";

export function ProductForm({ t, units, product }: { t: UiText; units: { key: string; name: string }[]; product?: Product }) {
  const id = (name: string) => `${product?.id ?? "new"}-${name}`;
  const amount = (cents: number | null | undefined) => (cents == null ? "" : String(cents / 100));
  return (
    <ActionForm action={saveProductAction}>
      {(state, pending) => (
        <>
          {product && <input type="hidden" name="id" value={product.id} />}
          <Field id={id("name")} name="name" label={t.name} defaultValue={product?.name} state={state} />
          <Field id={id("aliases")} name="aliases" label={t.aliases} hint={t.aliasesHint} defaultValue={product?.aliases.join(", ")} state={state} />
          <div className="grid">
            <div className="field">
              <label htmlFor={id("unit")}>{t.unit}</label>
              <select id={id("unit")} name="unit" key={state.values?.unit ?? product?.unit} defaultValue={state.values?.unit ?? product?.unit ?? "piece"}>
                {units.map((u) => <option key={u.key} value={u.key}>{u.name}</option>)}
              </select>
            </div>
            <Field id={id("price")} name="price" label={t.price} inputMode="decimal" defaultValue={amount(product?.priceCents)} state={state} />
            <Field id={id("stock")} name="stock" label={t.inStock} inputMode="decimal" defaultValue={product ? String(product.stock) : ""} state={state} />
            <Field id={id("low")} name="lowStockAt" label={t.lowAt} inputMode="decimal" defaultValue={String(product?.lowStockAt ?? 5)} state={state} />
          </div>
          <Field id={id("cost")} name="cost" label={t.cost} hint={t.costHint} inputMode="decimal" defaultValue={amount(product?.costCents)} state={state} />
          <Submit pending={pending}>{t.save}</Submit>
        </>
      )}
    </ActionForm>
  );
}
