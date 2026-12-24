# Deployment

## 1. Database: Supabase

1. Create a project at supabase.com.
2. Choose **Connect** and copy the **Transaction pooler** connection string. Add `?sslmode=require&uselibpqcompat=true` to the end, so that the connection is encrypted.
3. Create the tables from your computer:

   ```
   DATABASE_URL="postgresql://..." npm run db:migrate
   ```

   Run this again after every update that adds a file to `supabase/migrations`. Use this command or the Supabase CLI for migrations, not both.

Only the server talks to the database. Row level security is on with no policies, so Supabase's public API cannot read any table.

## 2. App: Vercel

1. Import the repository as a new project.
2. Add `DATABASE_URL`, and `ANTHROPIC_API_KEY` if you want Claude to interpret speech. `.env.example` lists every setting.
3. Deploy, then open `/api/health`. It shows `{"ok":true}` when the database is ready.

Any host that runs Node.js works the same way: `npm run build`, then `npm start`. The site must use https, because browsers block the microphone and sign-in cookies without it.

Claude Opus 5.6 is the default model and needs an Anthropic organisation with 30-day data retention. Set `CLAUDE_MODEL` to use another.

## 3. WhatsApp

1. Create an app at developers.facebook.com and add the **WhatsApp** product.
2. Set the five `WHATSAPP_` variables. `WHATSAPP_VERIFY_TOKEN` is any long random text you choose. `WHATSAPP_SHOP_LOGIN` is what the shop owner signs in with.
3. In the app's WhatsApp configuration, set the callback address to `https://your-site/api/whatsapp/webhook`, enter the same verify token, and subscribe to **messages**.

Replies wait for the owner unless they turn on automatic answers. WhatsApp allows free-form replies only within 24 hours of the customer's last message.

## Before real shops use it

- Turn on database backups in Supabase.
- Publish a privacy notice. Sales records and customer phone numbers are personal data under Kenya's Data Protection Act.
- Add a password reset.
