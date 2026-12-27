import type { Metadata } from "next";
import { HistoryList } from "@/components/history-list";
import { UndoForm } from "@/components/undo-form";
import { getDb } from "@/lib/db";
import { requireBusiness } from "@/lib/session";
import { listHistory } from "@/lib/shop";
import { ui } from "@/lib/ui";

export const metadata: Metadata = { title: "History" };

export default async function HistoryPage() {
  const business = await requireBusiness();
  const t = ui(business.settings.language);
  const entries = await listHistory(await getDb(), business.id, { limit: 100 });
  return (
    <div className="stack">
      <h1>{t.history}</h1>
      <HistoryList t={t} business={business} entries={entries} undo={(id, about) => <UndoForm id={id} t={t} about={about} />} />
    </div>
  );
}
