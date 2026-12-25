# SautiBiz

SautiBiz lets a shop owner run their business by speaking, in English or Kiswahili. It is built for entrepreneurs who are blind, have low vision, have limited mobility, or find reading and typing hard.

Built for Hack for Inclusion 2027, Disability-Led Enterprise track.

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
| Read my messages | Soma ujumbe | Reads a customer message and offers a reply |
| Give me my business report | Nipe ripoti ya biashara | The full spoken report |
| How is my shop today? | Duka langu linaendeleaje leo? | Sales, what is running low, and who is waiting |
| Set up my shop | Niandalie duka | Asks what you sell, one short question at a time, and saves each product after your yes |
| Undo | Tengua | Reverses the last entry and corrects the stock |

The yellow button is in the same place on every page, so you can speak wherever you are. Everything can also be done by typing, by touch or with a keyboard, on the Stock, Reports, Messages and History pages.

## How it works

```
 voice > browser speech recognition > text
 text  > AI, or the built-in parser > one command, such as "record sale"
 command > code checks products, stock and amounts > "Shall I save it?"
 yes > one database transaction > spoken reply
```

- **AI understands, code decides.** The AI only turns speech into a command. It never sees sales figures and never writes to the database. Every amount the owner hears is calculated by code from saved records.
- **Nothing is saved by accident.** Changes are read back first. A repeated "yes" or a resent request is saved once. Stock cannot go below zero. Sales, stock changes and expenses can be undone and stay visible in the history.
- **It keeps working without AI.** When no AI is set up or it cannot be reached, a built-in parser handles the commands above.

| Part | Technology |
|---|---|
| Interface | Next.js, React, TypeScript |
| Database | PostgreSQL: Neon when hosted, embedded PGlite on your computer |
| Understanding | Cloudflare Workers AI, or the Claude API when a key is set, with a built-in parser as backup |
| Pictures | 3D models rendered once with Blender, see [tools/art](tools/art/README.md) |
| Speech | The browser's own speech recognition and voices |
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
| `/questions`, `/about`, `/privacy`, `/contact` | Information for visitors. Add `?lang=sw` for Kiswahili |
| `/signup`, `/login` | Open a shop, or come back to one |
| `/app` | The shop: Talk, Stock, Reports, Messages, History and Settings |

The email address on the Contact page is `CONTACT_EMAIL` in `src/lib/site.ts`. It is a placeholder that cannot receive messages until you replace it.

If the site moves to another address, set `SITE_URL` so shared links and search engines use it.

## Known limits

- Speech recognition comes from the browser. Chrome sends audio to Google to do this, needs the internet, and Firefox does not support it. Typing works everywhere.
- Many devices have no Kiswahili voice. Replies are then shown as text and announced to screen readers.
- The Kiswahili wording should be reviewed by a fluent speaker before public use.
- There is no password reset yet, and one deployment connects one WhatsApp number.
- Profit is an estimate, and needs a buying price for each product.

## More

- [Deploying to Cloudflare and Neon, and connecting WhatsApp](docs/deployment.md)
- [Five-minute demo script and user testing plan](docs/demo-and-testing.md)
