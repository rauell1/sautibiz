import type { Metadata } from "next";
import { removeProductAction } from "../../actions";
import { Goods } from "@/components/art";
import { ConfirmButton } from "@/components/forms";
import { AskButton, QuickButtons } from "@/components/talk";
import { ProductForm } from "@/components/product-form";
import { getDb } from "@/lib/db";
import { pictureOf } from "@/lib/goods";
import { amountOf, unitName, UNITS } from "@/lib/language/units";
import { money } from "@/lib/say";
import { requireBusiness } from "@/lib/session";
import { listProducts } from "@/lib/shop";
import type { Product } from "@/lib/types";
import { fill, ui } from "@/lib/ui";

export const metadata: Metadata = { title: "Stock" };

export default async function StockPage() {
  const business = await requireBusiness();
  const { language } = business.settings;
  const t = ui(language);
  const isLow = (p: Product) => p.stock <= p.lowStockAt;
  // What needs attention comes first. The rest stay in alphabetical order.
  const products = (await listProducts(await getDb(), business.id)).sort((a, b) => Number(isLow(b)) - Number(isLow(a)));
  const units = Object.keys(UNITS).map((key) => ({ key, name: unitName(key, language) }));
  return (
    <div className="stack">
      <div className="page-top">
      <h1>{t.stock}</h1>
      <div className="adders">
      <AskButton text={t.setupAsk} className="primary" byVoice>{t.addBySpeaking}</AskButton>
      <details open={!products.length} className="add">
        <summary className="button">{t.addProduct}</summary>
        <div className="panel"><ProductForm t={t} units={units} /></div>
      </details>
      </div>
      </div>
      {!products.length && <p>{t.noProducts}</p>}
      <ul className="goods">
        {products.map((p) => (
          <li key={p.id}>
            <div className="stand"><Goods name={pictureOf(p)} /></div>
            <div className="about">
              <h2>{p.name}</h2>
              <p className="quiet">{fill(t.per, { price: money(p.priceCents, business.currency), unit: unitName(p.unit, language) })}</p>
            </div>
            <div className="left">
              <p className="amount">{amountOf(p.stock, p.unit, language)}</p>
              {isLow(p) && <p className="tag">{p.stock <= 0 ? t.out : t.low}</p>}
            </div>
            <QuickButtons id={p.id} name={p.name} inStock={p.stock > 0} />
            <details>
              <summary>{fill(t.edit, { name: p.name })}</summary>
              <ProductForm t={t} units={units} product={p} />
              <form action={removeProductAction} className="end">
                <input type="hidden" name="id" value={p.id} />
                <ConfirmButton className="danger" ask={fill(t.removeAsk, { name: p.name })}>{fill(t.remove, { name: p.name })}</ConfirmButton>
              </form>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
