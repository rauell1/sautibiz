import type { Metadata } from "next";
import { removeProductAction } from "../../actions";
import { ConfirmButton } from "@/components/forms";
import { ProductForm } from "@/components/product-form";
import { getDb } from "@/lib/db";
import { amountOf, unitName, UNITS } from "@/lib/language/units";
import { money } from "@/lib/say";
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
      <h1>{t.stock}</h1>
      {!products.length && <p>{t.noProducts}</p>}
      <details open={!products.length} className="panel">
        <summary>{t.addProduct}</summary>
        <ProductForm t={t} units={units} />
      </details>
      <ul className="lines">
        {products.map((p) => (
          <li key={p.id}>
            <h2>{p.name}</h2>
            <p>
              {amountOf(p.stock, p.unit, language)}
              {p.stock <= p.lowStockAt && <span className="bad"> {p.stock <= 0 ? t.out : t.low}</span>}
            </p>
            <p className="quiet">{fill(t.per, { price: money(p.priceCents, business.currency), unit: unitName(p.unit, language) })}</p>
            <details>
              <summary>{fill(t.edit, { name: p.name })}</summary>
              <ProductForm t={t} units={units} product={p} />
              <form action={removeProductAction} style={{ marginTop: "1rem" }}>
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
