# SautiBiz for Android Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** An Android app that works offline, updates itself and is released together with the website.

**Architecture:** A Kotlin WebView shell around the live site. A service worker serves an offline shop that runs the existing assistant on PGlite. Confirmed changes queue on the phone and go to `/api/sync`.

**Tech Stack:** Next.js, PGlite, esbuild, Kotlin, androidx.webkit, WorkManager, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-25-android-app-design.md`

## Global Constraints

- English and Kiswahili for every new sentence. WCAG 2.2 AA on every new page.
- minSdk 26. Version comes only from `package.json`; versionCode = major*10000 + minor*100 + patch.
- The bridge accepts messages only from the site's own origin.
- Only the app stores a shop on the device.

## Review Focus

1. The connection drops after "yes" was sent but before the reply: saved exactly once.
2. The phone's clock is wrong: the sale still lands on the right day.
3. An offline entry is undone offline before it was ever sent.
4. Another shop signs in on the same phone: queues never mix.
5. A download is cut short or tampered with: it is never installed.

### Task 1: Sync on the server
Files: `src/lib/assistant.ts`, `shop.ts`, `debts.ts`, new `src/lib/sync.ts`, `src/app/api/{sync,offline,stock-alerts}/route.ts`, a migration, `tests/sync.test.ts`.
Produces: `syncChanges(db, business, { sentAt, changes }) => { results: { id, status: "saved" | "already" | "failed", notice? }[] }`, `snapshot(db, business) => Snapshot`.
- [ ] Failing tests: once only; real time; wrong clock; short stock to zero with `needsCount`; overpayment; taken name; undo of an offline entry; lost "yes"; other shop's ids.
- [ ] Implement, then `npx vitest run`.

### Task 2: Offline shop
Files: `src/offline/*`, `scripts/build-offline.mjs`, `src/components/phone.ts`, `src/components/app-link.tsx`, `tests/offline.test.ts`, `e2e/offline.spec.ts`.
Produces: `openOfflineShop(snapshot, queue)`, `public/app-worker.js`, `public/offline/*`.
- [ ] Failing tests: snapshot round trip gives the same answers; queue replays; browser test sells offline and syncs.
- [ ] Implement, then run both suites.

### Task 3: Android app
Files: `android/**`.
- [ ] Shell, bridge, speech, voice, widget, alerts, background sync; unit tests for version and manifest rules.
- [ ] `gradlew testDebugUnitTest lintDebug assembleDebug`.

### Task 4: Updates and releases
Files: `Updater.kt`, `.github/workflows/{ci,release}.yml`, `scripts/release-check.mjs`, `/android` page, docs.
- [ ] Unit tests for update rules; emulator test from one version to the next with a local server, plus a tampered file.

### Task 5: End to end on the emulator
- [ ] Sign in, go offline, sell, reconnect, check the server; widget; alert; update.
