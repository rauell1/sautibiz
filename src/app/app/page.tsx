import { Talk } from "@/components/talk";
import { requireBusiness } from "@/lib/session";
import { fill, ui } from "@/lib/ui";

export default async function TalkPage() {
  const business = await requireBusiness();
  const t = ui(business.settings.language);
  return <Talk t={t} settings={business.settings} greeting={fill(t.greeting, { name: business.ownerName })} />;
}
