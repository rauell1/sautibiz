# SautiBiz for Android: design

Approved on 25 December 2026.

## Why

Shop owners lose their internet connection often, and today SautiBiz stops when they do. An Android app keeps the shop open offline, hears better, starts listening from the home screen and warns about low stock. It also answers the judges' "what next?".

## Goals

- Talk, Stock, Debts, History and today's totals work with no internet.
- Entries made offline show "waiting to send", go up once each, and keep the time they really happened.
- Android's own speech recogniser and voices, with product names as hints.
- A home screen button that opens the app already listening.
- An alert when a product falls to its warning level, from this phone or another device.
- The app updates itself from GitHub releases.
- One version number and one release for the website and the app.

## Not included

WhatsApp replies, settings, account changes and editing product details offline. An iPhone app. Google Play, whose rules forbid apps that update themselves.

It would be a failure if a sale were lost, saved twice or put on the wrong day, or if the app's rules drifted from the website's.

## Approaches

1. **One app around the website, with the same assistant running on the phone when offline. Chosen.** Website changes appear in the app at once, and there is one set of rules.
2. A separate native app. Best fit with the phone, but a second copy of the assistant, in two languages, that drifts.
3. Make the whole product store everything on the phone first. The strongest offline story, but it rewrites every page.

## How it works

**Online**, the app shows the live site. After each saved change the page stores a snapshot of the shop (goods, debts, the last 35 days) on the phone.

**Offline**, a service worker answers with an offline shop: the same assistant, the same screens, and a small PostgreSQL (PGlite) in memory, filled from the snapshot and the queue. The service worker is only switched on inside the app, so a shared computer never keeps a copy of a shop.

**The queue** holds confirmed changes: `{ id, at, sentence id, change }`. `POST /api/sync` applies each one in its own transaction, keyed by `id`, so sending twice saves once. Times are corrected for a wrong phone clock.

**When the shop has changed meanwhile** (decided with the owner of this project):
- Not enough stock: the sale is saved, stock goes to zero through a visible correction, and the product is marked "please count" until it is counted.
- A payment larger than the debt: the debt goes to zero and the owner is told.
- A new product whose name is taken: saved as "Name (2)" and the owner is told.
- A counted stock: the count holds for its own time, and later changes are applied to it.
- Anything that cannot be saved is reported to the owner in words. Nothing disappears silently.

**Updates.** Each release carries `update.json` with the version and the file's SHA-256. The app reads it from the release's fixed address, not GitHub's API, which limits calls per shared mobile address. It checks the hash, package name and signing key, then installs. Android requires the owner to allow this once. From Android 12, later updates install while the app is not in use.

**Releases.** `package.json` holds the version. Pushing a `v` tag tests everything, updates the database and website, checks that the live site reports the new version, and only then publishes the signed app.

## Limits

- The first start needs the internet, to sign in and fetch the shop.
- Offline speech needs the language on the phone. Kiswahili may not be offered. Typing always works.
- The app must accept older queues for good, because a phone can be offline across releases.

## Added on 25 December 2026, after a check against the owner's brief

- **Not saved until the server says so.** Without internet every reply says "Kept on this phone, waiting to be sent", never "saved" or "recorded". When a reply was lost, the app says it cannot tell whether it was saved, sends it again with the same id, and it is saved once.
- **TalkBack.** While a screen reader is on, the app does not speak. Replies are announced through the page's live region. It also does not start listening by itself after a question, because the microphone would hear TalkBack. The owner presses the yellow button to answer.
- **Text size.** The page follows the phone's text size up to 200 percent, and changes its layout along with it. A larger size chosen in Settings still counts.
- **Two workers.** The website keeps `public/sw.js` for every browser. The app has `public/app-worker.js`, for `/app` only. Each removes only its own old copies.
