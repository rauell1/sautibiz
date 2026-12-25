import Link from "next/link";
import { PublicShell } from "@/components/public-shell";

export default function NotFound() {
  return (
    <PublicShell lang="en" path="/" narrow>
      <h1>This page does not exist</h1>
      <p>The address may be mistyped, or the page has moved. <Link href="/">Go to the first page</Link></p>
      <p lang="sw">Ukurasa huu haupo. <Link href="/?lang=sw">Nenda kwenye ukurasa wa kwanza</Link></p>
    </PublicShell>
  );
}
