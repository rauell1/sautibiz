import type { ReactNode } from "react";
import { Goods } from "@/components/art";
import { QuickButtons } from "@/components/talk";
import { pictureOf } from "@/lib/goods";
import { amountOf, unitName } from "@/lib/language/units";
import { money } from "@/lib/say";
import type { Business, Product } from "@/lib/types";
import { fill, type UiText } from "@/lib/ui";

export function GoodsList({ t, business, products, children }: {
  t: UiText; business: Business; products: Product[]; /** More about one product, such as a form to change it. */ children?: (product: Product) => ReactNode;
}) {
  const { language } = business.settings;
  const isLow = (p: Product) => p.stock <= p.lowStockAt;
  // What needs attention comes first. The rest stay in alphabetical order.
  const urgency = (p: Product) => (p.needsCount ? 2 : isLow(p) ? 1 : 0);
  return (
    <ul className="goods">
      {[...products].sort((a, b) => urgency(b) - urgency(a)).map((p) => (
        <li key={p.id}>
          <div className="stand"><Goods name={pictureOf(p)} /></div>
          <div className="about">
            <h2>{p.name}</h2>
            <p className="quiet">{fill(t.per, { price: money(p.priceCents, business.currency), unit: unitName(p.unit, language) })}</p>
          </div>
          <div className="left">
            <p className="amount">{amountOf(p.stock, p.unit, language)}</p>
            {(p.needsCount || isLow(p)) && <p className="tag">{p.needsCount ? t.countNow : p.stock <= 0 ? t.out : t.low}</p>}
          </div>
          <QuickButtons id={p.id} name={p.name} inStock={p.stock > 0} />
          {children?.(p)}
        </li>
      ))}
    </ul>
  );
}
