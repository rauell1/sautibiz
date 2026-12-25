# Deployment

The live site runs on Cloudflare Workers with a Neon PostgreSQL database. Hyperdrive, Cloudflare's connection pool, joins the two.

## 1. Database: Neon

1. Create a project at neon.tech, in the region closest to your customers.
2. Choose **Connect** and copy the connection string.
3. Create the tables from your computer:

   ```
   DATABASE_URL="postgresql://..." npm run db:migrate
   ```

   Run this again after every update that adds a file to `supabase/migrations`, before the new version goes live. A [release](android.md#releasing) does it for you.

Any PostgreSQL works. For Supabase, copy the **Transaction pooler** string and add `?sslmode=require&uselibpqcompat=true` to the end. Only the server talks to the database. Row level security is on with no policies, so Supabase's public API cannot read any table.

## 2. App: Cloudflare Workers

`wrangler.jsonc` holds the setup. For your own Cloudflare account:

1. In Cloudflare, open **Hyperdrive** and add your database with its direct (not pooled) address. Turn caching off, so that a sale shows in the stock count at once.
2. Put the Hyperdrive ID in `wrangler.jsonc`.
3. Run `npm run cf:deploy` for the first deployment. After that, use [releases](android.md#releasing), which update the website and the Android app together. Do not also connect the repository under **Workers Builds**: it would put every merge online without the app and without the database changes.
4. Open `/api/health`. It shows `"ok":true` and the version when the database is ready.

Add secrets in the Worker's **Settings > Variables and Secrets**, or with `npx wrangler secret put NAME`. `.env.example` lists every setting, and `DATABASE_URL` is not needed when Hyperdrive is set up.

### Which AI understands speech

- **Workers AI** is the default on Cloudflare and needs no key. It uses the `AI` binding in `wrangler.jsonc`, and Cloudflare charges the account for use above the free daily allowance.
- **Claude** takes over when you add `ANTHROPIC_API_KEY`, except in practice shops.
- **The built-in parser** does the work when neither is available, and whenever an AI call fails.

The Privacy page says that text is understood by AI running on Cloudflare. If you set a Claude API key, change that sentence in `src/lib/ui.ts`, in both languages.

Each shop may make 300 AI calls a day (`AI_DAILY_LIMIT`). A practice shop may make 40, and all practice shops together 2,000.

Cloudflare retires models from time to time. If the logs show `Workers AI model ... failed`, choose a current one in `src/lib/ai.ts`.

To try the Workers build on your computer, start PostgreSQL, set `localConnectionString` in `wrangler.jsonc`, and run `npm run cf:preview`. Sign in with `npx wrangler login` first, because Workers AI always runs on Cloudflare.

Use the Workers Paid plan. Checking a password is slow on purpose and can go over the free plan's processor limit.

Any host that runs Node.js also works: set `DATABASE_URL`, then `npm run build` and `npm start`. The site must use https, because browsers block the microphone and sign-in cookies without it.

Claude Opus 5.6 is the default model and needs an Anthropic organisation with 30-day data retention. Set `CLAUDE_MODEL` to use another.

## 3. WhatsApp

1. Create an app at developers.facebook.com and add the **WhatsApp** product.
2. Set the five `WHATSAPP_` variables. `WHATSAPP_VERIFY_TOKEN` is any long random text you choose. `WHATSAPP_SHOP_LOGIN` is what the shop owner signs in with.
3. In the app's WhatsApp configuration, set the callback address to `https://your-site/api/whatsapp/webhook`, enter the same verify token, and subscribe to **messages**.

Replies wait for the owner unless they turn on automatic answers. WhatsApp allows free-form replies only within 24 hours of the customer's last message.

## Before real shops use it

- Check the database's backup and restore settings. Neon's free plan keeps only a few hours of history.
- Replace the placeholder address on the Contact page (`CONTACT_EMAIL` in `src/lib/site.ts`).
- Have the Privacy page checked. It says that spoken sentences, product names and customer messages are sent to an AI service. Sales records, debts, and customers' names and phone numbers are personal data under Kenya's Data Protection Act.
