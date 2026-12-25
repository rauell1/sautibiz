# Contributing

Thank you for helping. Reports from shop owners with disabilities are worth the most, and need no code: [open an issue](https://github.com/rauell1/sautibiz/issues/new/choose) in English or Kiswahili.

## Changing the code

1. Follow **Run it** in the [README](README.md). No accounts or keys are needed.
2. Make your change on a branch, with a test that fails without it.
3. Run the checks:

   ```
   npm run typecheck
   npm test
   npm run build && npm run test:e2e
   ```

4. Open a pull request. The same checks run there, against a real PostgreSQL server as well.

## Rules the app depends on

- **Nothing is saved without a yes**, unless the owner turned that off, and never when the app is unsure what it heard.
- **The AI never decides an amount and never writes to the database.** It turns a sentence into one command. Code does the rest.
- **Every database query is limited to one shop.** Changes to stock, sales or debts happen in a transaction.
- **Every feature works by voice, by typing, by touch and with a keyboard**, and passes the automatic accessibility checks in all three colour settings.
- **Both languages change together.** Interface text is in `src/lib/ui.ts` and spoken sentences are in `src/lib/say.ts`. The compiler reports a missing translation.
- **Yellow means "speak here"** and is used for nothing else.

## Where things are

| Folder | What is in it |
|---|---|
| `src/app` | Pages and server actions |
| `src/components` | Parts of the pages |
| `src/lib` | Shop records, accounts, the assistant and the AI |
| `src/lib/language` | The built-in understanding of English and Kiswahili |
| `supabase/migrations` | Database changes. Add a new file, never edit an old one |
| `tests`, `e2e` | Tests of the rules, and tests in a browser |
| `tools/art` | The 3D models behind the pictures |

## Licence

SautiBiz uses the [MIT licence](LICENSE). By contributing, you agree that your work is shared under it.
