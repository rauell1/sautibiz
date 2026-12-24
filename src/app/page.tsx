import Link from "next/link";
import { redirect } from "next/navigation";
import { demoAction } from "./actions";
import { currentBusiness } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (await currentBusiness()) redirect("/app");
  return (
    <>
      <header className="bar">
        <div className="inner row between">
          <p className="brand">SautiBiz</p>
          <nav aria-label="Account" className="row">
            <Link className="button" href="/login">Sign in</Link>
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="wrap">
        <section className="hero">
          <div>
            <h1>Run your shop by speaking.</h1>
            <p className="lead">
              Record sales, check stock and hear how the day went, in English or Kiswahili. SautiBiz is made for shop
              owners who are blind, have low vision, or find typing and reading hard.
            </p>
            <div className="row">
              <Link className="button primary" href="/signup">Create your shop</Link>
              <form action={demoAction} className="row">
                <button name="language" value="en">Try a practice shop</button>
                <button name="language" value="sw" lang="sw">Jaribu kwa Kiswahili</button>
              </form>
            </div>
          </div>
          <div className="exchange">
            <p><b>You say</b>I have sold three packets of sugar and two litres of cooking oil.</p>
            <p><b>SautiBiz answers</b>You sold 3 packets of Sugar and 2 litres of Cooking oil. The total is KES 1,120. Shall I save it?</p>
          </div>
        </section>
        <section aria-labelledby="what">
          <h2 id="what">What you can do with your voice</h2>
          <ul className="points">
            <li><h3>Record what you sell</h3><p>Stock and totals update by themselves. Every change is read back to you first, and mistakes can be undone.</p></li>
            <li><h3>Know what is on the shelf</h3><p>Ask how much is left, or what needs restocking before it runs out.</p></li>
            <li><h3>Hear how business is going</h3><p>Sales, expenses, estimated profit and best sellers, spoken at the end of the day.</p></li>
            <li><h3>Answer customers</h3><p>SautiBiz writes a reply from your real prices and stock. You decide whether to send it.</p></li>
          </ul>
        </section>
      </main>
    </>
  );
}
