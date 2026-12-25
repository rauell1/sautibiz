# SautiBiz

SautiBiz lets a shop owner run their business by speaking, in English or Kiswahili. It is built for entrepreneurs who are blind, have low vision, have limited mobility, or find reading and typing hard.

**[Open SautiBiz](https://sautibiz.rauell.workers.dev)** and press **Try a practice shop**. No account is needed. [Kwa Kiswahili](https://sautibiz.rauell.workers.dev/?lang=sw). On Android, [get the app](https://sautibiz.rauell.workers.dev/android), which also works without internet.

[![Checks](https://github.com/rauell1/sautibiz/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/rauell1/sautibiz/actions/workflows/ci.yml)

![The first page of SautiBiz: a shop front with a striped awning, a shelf of goods, and a large yellow button that says Press and speak](docs/pictures/home.webp)

Built for Hack for Inclusion 2027, Disability-Led Enterprise track. It has not been tested with disabled shop owners yet. [That is the next step](docs/demo-and-testing.md).

## Run it

You need Node.js 20.9 or newer. No accounts, keys or database are required.

```
npm install
npm run dev
```

Open http://localhost:3000 in Chrome, Edge or Safari. Press the yellow button on the first page to try a sale straight away, or choose **Try a practice shop** for the whole app.

## What it does

| Say this | Kiswahili | Result |
|---|---|---|
| I sold three packets of sugar and two litres of cooking oil | Nimeuza pakiti tatu za sukari na lita mbili za mafuta | Reads the sale back, then saves it and updates stock after your yes |
| Add ten loaves of bread | Ongeza mikate kumi | Adds stock |
| I spent 200 shillings on transport | Nimetumia shilingi mia mbili kwa usafiri | Records an expense |
| How much have I sold today? | Nimeuza kiasi gani leo? | Sales, expenses and estimated profit |
| How many packets of sugar are left? | Nina pakiti ngapi za sukari? | Stock of one product |
| What is running low? | Bidhaa gani zinaisha? | Products to restock |
| Change the price of sugar to 170 | Badilisha bei ya sukari iwe 170 | Changes a price |
| Mary took two packets of sugar on credit | Mary amechukua pakiti mbili za sukari kwa deni | Reads it back, then updates the stock and Mary's debt |
| Mama Njeri has paid 200 | Mama Njeri amelipa mia mbili | Takes a payment off a debt |
| Who owes me money? | Nani ana deni? | Every debt, the largest first |
| Read my messages | Soma ujumbe | Reads a customer message and offers a reply |
| Give me my business report | Nipe ripoti ya biashara | The full spoken report |
| How is my shop today? | Duka langu linaendeleaje leo? | Sales, what is running low, and who is waiting |
| Set up my shop | Niandalie duka | Asks what you sell, one short question at a time, and saves each product after your yes |
| Undo | Tengua | Reverses the last entry and corrects the stock |

![Four phone screens: a sale read back with Yes and No buttons, a sale on credit in Kiswahili, the debt book, and the highest contrast colours with large text](docs/pictures/phones.webp)

The yellow button is in the same place on every page, so you can speak wherever you are. Everything can also be done by typing, by touch or with a keyboard, on the Stock, Debts, Reports, Messages and History pages.

Owners stay in control of their records. In Settings they can download everything for a spreadsheet, get a recovery code for a forgotten password, and delete the whole shop.

![The Reports page: sales, expenses, estimated profit, money owed, the last seven days and the best sellers](docs/pictures/reports.webp)

## How it works

```
 voice > browser speech recognition > text
 text  > AI, or the built-in parser > one command, such as "record sale"
 command > code checks products, stock and amounts > "Shall I save it?"
 yes > one database transaction > spoken reply
```

- **AI understands, code decides.** The AI only turns speech into a command. It never sees sales figures and never writes to the database. Every amount the owner hears is calculated by code from saved records.
- **Nothing is saved by accident.** Changes are read back first. A repeated "yes" or a resent request is saved once. Stock and debts cannot go below zero. A name that is new to the debt book is always pointed out, so a misheard name is noticed. Every entry can be undone, and stays visible in the history.
- **The Android app keeps working without internet.** It runs the same shop code on a copy of the shop kept on the phone, and the website saves each entry once, with its real time, when the connection is back. [How it works](docs/android.md).
- **It keeps working without AI.** When no AI is set up or it cannot be reached, a built-in parser handles the commands above.

| Part | Technology |
|---|---|
| Interface | Next.js, React, TypeScript |
| Database | PostgreSQL: Neon when hosted, embedded PGlite on your computer |
| Understanding | Cloudflare Workers AI, or the Claude API when a key is set, with a built-in parser as backup |
| Pictures | 3D models rendered once with Blender, see [tools/art](tools/art/README.md) |
| Speech | The browser's own speech recognition and voices, or Android's in the app |
| Android app | Kotlin, in [android](android). It shows the website, and adds offline use, speech, a home screen button and alerts |
| Customer messages | WhatsApp Cloud API |

## Accessibility

- A yellow talk button on every page, always in the same place on a phone, with a tone and vibration when listening starts and stops.
- A setting for screen reader users, so replies are announced once and not spoken over.
- Listens for "yes" without another press. A hands-free mode keeps listening after every reply.
- Pictures are only decoration. In the highest contrast colours, 3D icons become plain line drawings.
- Three text sizes, dark and highest-contrast colours, and four speaking speeds.
- The Atkinson Hyperlegible typeface, made for low-vision readers.
- Automated WCAG 2.2 AA checks run on every page. They cannot replace testing with disabled users: see [the testing plan](docs/demo-and-testing.md).

Text is left-aligned on purpose. Justified text creates uneven gaps that make reading harder for people with dyslexia or low vision, and WCAG advises against it.

## Checks

```
npm run typecheck
npm test
npm run build && npm run test:e2e
```

`npx playwright install chromium` is needed once before the browser tests.

## Pages

| Address | What it is |
|---|---|
| `/` | The shopfront, with a working trial that stays in the browser and records nothing |
| `/android` | What the Android app adds, and how to install it |
| `/questions`, `/about`, `/privacy`, `/contact` | Information for visitors. Add `?lang=sw` for Kiswahili |
| `/signup`, `/login`, `/reset` | Open a shop, come back to one, or set a new password with a recovery code |
| `/offline.html` | What `public/sw.js` shows when there is no internet. No shop records are kept on the phone. The Android app has its own worker, `public/app-worker.js`, for `/app` |
| `/app` | The shop: Talk, Stock, Debts, Reports, Messages, History and Settings |

The email address on the Contact page is `CONTACT_EMAIL` in `src/lib/site.ts`. It is a placeholder that cannot receive messages until you replace it.

If the site moves to another address, set `SITE_URL` so shared links and search engines use it.

## Known limits

- Speech recognition comes from the browser. Chrome sends audio to Google to do this, needs the internet, and Firefox does not support it. Typing works everywhere.
- Without internet, the app understands with the built-in parser, and reports, customer messages and settings are not available. Speaking offline depends on the phone having the language.
- Many devices have no Kiswahili voice. Replies are then shown as text and announced to screen readers.
- The Kiswahili wording should be reviewed by a fluent speaker before public use.
- An owner who loses both the password and the recovery code cannot get back in. SautiBiz sends no email or SMS.
- One deployment connects one WhatsApp number.
- Profit is an estimate, and needs a buying price for each product.

## More

- [Deploying to Cloudflare and Neon, and connecting WhatsApp](docs/deployment.md)
- [The Android app, and how to release the website and the app together](docs/android.md)
- [Five-minute demo script and user testing plan](docs/demo-and-testing.md)
- [Contributing](CONTRIBUTING.md) and [reporting a security problem](SECURITY.md)

## Licence

[MIT](LICENSE). You may use, change and share the code, as long as you keep the copyright notice.
