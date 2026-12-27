import type { Metadata } from "next";
import { removeProductAction } from "../../actions";
import { ConfirmButton } from "@/components/forms";
import { GoodsList } from "@/components/goods-list";
import { AskButton } from "@/components/talk";
import { ProductForm } from "@/components/product-form";
import { getDb } from "@/lib/db";
import { unitName, UNITS } from "@/lib/language/units";
import { requireBusiness } from "@/lib/session";
import { listProducts } from "@/lib/shop";
import { fill, ui } from "@/lib/ui";

export const metadata: Metadata = { title: "Stock" };

export default async function StockPage() {
  const business = await requireBusiness();
  const { language } = business.settings;
  const t = ui(language);
  const products = await listProducts(await getDb(), business.id);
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
      <GoodsList t={t} business={business} products={products}>
        {(p) => (
          <details>
            <summary>{fill(t.edit, { name: p.name })}</summary>
            <ProductForm t={t} units={units} product={p} />
            <form action={removeProductAction} className="end">
              <input type="hidden" name="id" value={p.id} />
              <ConfirmButton className="danger" ask={fill(t.removeAsk, { name: p.name })}>{fill(t.remove, { name: p.name })}</ConfirmButton>
            </form>
          </details>
        )}
      </GoodsList>
    </div>
  );
}
