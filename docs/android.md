# The Android app

The app in [`android`](../android) shows the website, so both always have the same pages. It adds what a website cannot do on a phone:

- **Offline use.** The website hands the app's browser a service worker and a small offline shop (`src/offline`). It runs the same assistant code as the server, on a copy of the shop in a database on the phone. Entries wait in a queue and go to `/api/sync`, which saves each one once, with the time it really happened. Ordinary browsers do not get any of this.
- **Speech.** Android's recogniser, with the names of the shop's products as hints, and the phone's own voices.
- **A button on the home screen** that opens the app already listening.
- **Low stock alerts**, straight after a sale on the phone. See [what stops when the app is closed](#what-stops-when-the-app-is-closed).
- **Updates** from this repository's GitHub releases.

If more was sold offline than the records say was in stock, the sale is kept, the stock goes to zero, and the owner is asked to count that product.

## What stops when the app is closed

The app asks Android to send waiting entries, look at the stock every hour and install updates while it is closed. **Do not promise any of these to owners.** Many phones stop apps to save the battery. On an Infinix HOT 60 Pro+ with Android 16, the phone froze the app 5 to 10 seconds after it was left and removed its scheduled work. Turning off battery optimisation gave it about 30 seconds, and the phone's own auto-start switch made no difference.

Nothing is lost. When the app is open and has internet, it sends what is waiting, and it offers an update with a button. When the owner has allowed updates without asking, the button only appears if the update has waited for a day. Alerts about sales made on another phone would need a push service, such as Firebase Cloud Messaging.

## Releasing

One tag releases the website and the app together:

```
npm version minor
git push --follow-tags
```

`npm version` changes the number in `package.json`, which both use. Use `patch` for a small fix. The last two numbers must stay below 100. Do it on `main`, when everything for the release has been merged.

[The release workflow](../.github/workflows/release.yml) then runs every check, builds and signs the app, updates the database, puts the website online, waits until the website reports the new version, and publishes the app last. If a step fails, the later ones do not happen and phones keep the version they have. Correct the cause and choose **Re-run failed jobs**.

A database change must also work with the website that is still online, because it happens a moment before the new one arrives.

### Set it up once

**1. Make the signing key.** Android accepts an update only when it is signed with the same key as the installed app. Run this with Java 17 installed, and choose a long password:

```
keytool -genkeypair -keystore sautibiz.jks -alias sautibiz -keyalg RSA -keysize 4096 -validity 20000 -dname "CN=SautiBiz"
```

Keep `sautibiz.jks` and its password in two safe places outside this repository. **If you lose either, installed apps can never be updated again**, and every owner would have to remove the app and install a new one. Anybody who has both can make an app that phones accept as an update.

**2. Make a Cloudflare token.** In the Cloudflare dashboard, open **My Profile > API Tokens > Create Token** and use the template **Edit Cloudflare Workers**. Limit it to your account. If the deployment says it may not use Hyperdrive or Workers AI, add permission to read those.

**3. Add the secrets.** In the repository on GitHub, open **Settings > Secrets and variables > Actions** and add:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | The key file as text. In PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\sautibiz.jks")) \| Set-Clipboard` |
| `ANDROID_KEYSTORE_PASSWORD` | The password of the key |
| `CLOUDFLARE_API_TOKEN` | The token from step 2 |
| `CLOUDFLARE_ACCOUNT_ID` | Shown on the **Workers & Pages** page in Cloudflare |
| `DATABASE_URL` | The Neon connection string, as used for `npm run db:migrate` |

**4. Turn off Workers Builds.** In Cloudflare, open the Worker, then **Settings > Build**, and disconnect the repository. Otherwise every merge to `main` goes online by itself, without the app and before the database is ready for it.

Everybody who can push a tag can release. Under **Settings > Rules** you can limit tags that start with `v` to yourself.

## How the app updates itself

Every few hours, and when it is opened, the app reads `update.json` from the newest release. When there is a higher version it downloads the file and keeps it only if it matches the hash in `update.json` and is signed with the same key. Android checks the signature again. The update is installed while nobody is using the app, if the phone lets it work then. Otherwise the owner presses the button in the app. On Android 12 and newer this needs no press once the owner has allowed SautiBiz to install apps and has installed one update from within it. On older phones the owner gets a notification to press.

Google Play Protect may still show its own question, such as **App scan recommended**, for an app it has not seen before. The app cannot answer that for the owner. Choosing **Scan app** and then installing is fine.

A normal website change reaches the app as soon as the website is online, because the app shows the website. An installed update is only needed when `android` changes, but releasing both every time keeps the numbers the same.

Google plans to require that developers of apps from outside the Play Store are verified. Check when this reaches the countries of your users: https://developer.android.com/developer-verification.

## Working on it

You need the Android SDK and Java 17. Start the website with `npm run build && npm start -- -p 3100`, then:

```
cd android
./gradlew installDebug -Psite=http://localhost:3100
adb reverse tcp:3100 tcp:3100
```

`./gradlew testDebugUnitTest lintDebug` runs the app's checks. `npm run test:e2e` covers offline use in a browser, with a stand-in for the phone.
