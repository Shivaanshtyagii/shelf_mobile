# ShelfHub mobile

One Expo app (SDK 58, React Native, TypeScript) for Android and iOS. It uses the same API and accounts as `../frontend`.

## See it now

Double-click `Open ShelfHub Demo.command`. It starts the Pixel_8 emulator, a local mock with invented data (port 8796) and Metro (port 8097), then opens the app in Expo Go. Sign in as `riya@example.com` with the password `shelfhub`. Nothing in it touches a real server.

If it shows an older version, an earlier demo is still running, perhaps without a window, and the launcher is reusing it. Close any demo window, stop the demo's two servers, close Expo Go on the emulator, then open the demo again:

```sh
kill $(lsof -nP -tiTCP:8097 -tiTCP:8796 -sTCP:LISTEN)
```

The launcher uses Expo Go, which lacks two native parts: the PDF viewer and `modules/shelf-pdf`, which counts and draws PDF pages. There, PDFs open in another app and aren't screened on the phone. For the whole app, start the mock and Metro as below and build once with `npx expo run:android`.

To use a phone instead of the emulator, connect it by USB with debugging on, then run the same commands. An app from Expo or a store with the same ID has a different signature, so Android refuses to replace it with a local build. Remove it first, or add `applicationIdSuffix ".dev"` to the `debug` block of the generated `android/app/build.gradle` to install both.

## Run it yourself

Needs Node 22.13 or newer.

```sh
npm install
npm run mock-api                 # invented data on localhost:8787, no hosted database
EXPO_PUBLIC_API_URL=http://localhost:8787/api EXPO_PUBLIC_AUTH_URL=http://localhost:8787/auth npm start
adb reverse tcp:8787 tcp:8787    # Android emulator or USB phone
```

In the mock, sign in with any email and the password `shelfhub`. `mod@example.com` is a moderator with work waiting. New accounts and college emails use the code `123456`. A password reset prints its link in the mock's window. The top of `scripts/mock-api.mjs` lists its other switches.

For your own backend, run `cp .env.development.example .env.development.local`, fill in the Neon Auth address, and check it with `npm run check-env`.

| Where the app runs | How it reaches this computer |
| --- | --- |
| iOS simulator | `localhost` works |
| Android emulator, or an Android phone on USB | `adb reverse tcp:8080 tcp:8080` (8787 for the mock), then `localhost` works |
| A phone on Wi-Fi | Use this computer's address, such as `http://192.168.1.20:8080/api`. The server has to listen on that address. The mock listens only on this computer. |

### When to restart and when to rebuild

| You changed | Do this |
| --- | --- |
| Code | Nothing. It reloads. |
| An `EXPO_PUBLIC_` value | Stop Metro, run `npx expo start --clear`, reload the app. Release builds have to be built again. |
| `app.json`, a plugin or a native package | Build again: `npx expo run:android` or `npx expo run:ios` |

The feature parity version added native parts: `modules/shelf-pdf`, image manipulator, print, clipboard, web view, gesture handler, the camera permission and links to `shelfhub.in`. A development build made before them has to be rebuilt once. Google works there only against a local website on port 3000 with Metro on port 8081.

## Production

| Setting | Value |
| --- | --- |
| API | `https://shelfhub.in/api/shelf`, the default in release builds. Spring stays private. |
| Neon Auth | The production branch's base URL in `EXPO_PUBLIC_AUTH_URL` |
| App ID | `in.shelfhub.app` on Android and iOS |
| Deep links | `shelfhub://notes/<id>`, `shelfhub://notes/<id>?comment=<comment id>`, `shelfhub://members/<id>`, `shelfhub://u/<username>`, `shelfhub://messages/<member id>` |
| Website links | `https://shelfhub.in/notes/…`, `/members/…` and `/u/…` open in the app once the website announces it. See "Website links" below. |

`cp .env.production.example .env.production.local`, fill it in, then `npm run export:release`. It checks the settings first and stops on a local, insecure or mixed address.

**Accounts need the change below to be live.** `EXPO_PUBLIC_PROXY_BEARER` switches them on in a release build. It is on in this computer's production settings, but that doesn't show that the website supports it. Until someone has signed in with a release build, treat accounts as unverified. With the setting off, guests can still find and read notes, and the app explains why they can't sign in.

### What the app needs from `/api/shelf`

The app sends `Authorization: Bearer <Neon JWT>` with no cookies and no `Origin`. `frontend/src/app/api/shelf/[...path]/route.ts` supports this and is live. Its rules:

1. When that header is present, forward it to Spring and skip the cookie session. Spring already verifies the token.
2. Refuse a malformed header, or a header sent together with cookies, with 400. Never fall back to the cookie or to a guest.
3. Allow bearer writes without an `Origin`. Keep the check for cookie requests, which are the ones open to CSRF.
4. Return Spring's 401 as a 401 for bearer requests, not as the 502 that cookie requests get. The app answers a 401 by fetching a new token and trying once more.

To check it locally, take a token from a **development** account. Both should answer 200:

```sh
curl -i -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/shelf/auth/me
curl -i -H "Authorization: Bearer $TOKEN" http://localhost:8080/api/auth/me
```

Once it is deployed, set `EXPO_PUBLIC_PROXY_BEARER=true` and build again. `PROXY_BEARER=1 npm run mock-api` plays the finished version locally.

### What the app needs from `GET /notes/{id}`

`activity.likes` (number) and `activity.liked` (boolean, false for guests). The backend returns both since `1e2c708`. Against an older backend, the app uses the feed's numbers and hides the like button on notes that aren't in a loaded feed.

The same backend change adds `listingTitle` and `listingScope` to reports, `pickupLocation` and `pickupPlaceId` to pickups, and `scope` and `published_at` to saved notes. The app works without them and shows less.

### Password reset

Neon refuses `shelfhub://` addresses, so the email opens `https://shelfhub.in/mobile-auth/reset`. That page offers the app and the website's own form. **Deploy the website before a release with accounts switched on**, or the link leads nowhere.

### Website links

Android and iOS open `https://shelfhub.in/notes/…` in the app only when the website names the app. Both values are public. Add them to `/etc/shelf/web.env`, then restart the website:

| Name | Where to find it |
| --- | --- |
| `SHELF_ANDROID_CERT_SHA256` | Play Console → App integrity → App signing, or `eas credentials`. Separate several with commas. |
| `SHELF_APPLE_TEAM_ID` | Apple Developer → Membership |

Without them the two `/.well-known/` addresses answer 404 and links open the browser, which still works.

`/u/<username>` links also need a build made after `/u/` was added to `app.json`. For iPhones, the website's `apple-app-site-association` lists `/u/*` too, once the team ID is set.

### Address suggestions for pickups

Off by default, because Google charges for each search. Typed addresses, map previews and "Open in Google Maps" work without a key.

1. In Google Cloud, enable **Places API (New)** and **Maps Embed API**, then set a daily quota for Places before anything else.
2. Create a separate key for the app. Limit it to those two APIs. The Embed API can also be limited to `https://shelfhub.in/*`.
3. Set `EXPO_PUBLIC_GOOGLE_PLACES=true` and `EXPO_PUBLIC_GOOGLE_MAPS_KEY`, then build again.

A key inside an app can be read by anyone, so the quota is what limits the cost. The app searches only after three letters and half a second without typing, and at most 25 times per form.

## Connect the real services

These are steps for the owner, in a browser. The app itself only ever needs the public values above.

### 1. Neon

[Neon Console](https://console.neon.tech/) → the project → choose the branch. Do this once for development and once for production, and never mix them.

1. **Auth → base URL.** Copy it to `EXPO_PUBLIC_AUTH_URL`. It must equal `NEON_AUTH_BASE_URL` on the API and the website of the same environment.
2. **Auth → trusted domains.** `https://shelfhub.in` must be there for production. The app sends it as `Origin`.
3. **Google**, only if you want it in the app:
   - In [Google Cloud Console](https://console.cloud.google.com/) → OAuth client, the redirect address is `<Neon Auth base URL>/callback/google`. That is Google's return to Neon, not to the app.
   - Put Google's client ID and secret in Neon, never in this project. Neon's shared Google keys are for development only.
   - Neon refuses `shelfhub://` as a return address. The app uses the website's `/mobile-auth/return` instead, which opens the app. That page has to be deployed, and the website has to be a trusted domain.
   - Set `EXPO_PUBLIC_GOOGLE_AUTH=true` in development first. `GOOGLE_AUTH_HANDOFF.md` has the steps and what has been checked.

`SHELF_DB_URL`, `SHELF_DB_DIRECT_URL` and `NEON_AUTH_JWKS_URL` belong to the API server only.

To let Claude look at Neon settings, follow [Neon's MCP guide](https://neon.com/docs/ai/neon-mcp-server), check `claude mcp list`, and sign in with `/mcp` yourself. Use the read-only connection, for settings only.

### 2. Cloudflare R2

[Cloudflare dashboard](https://dash.cloudflare.com/) → R2.

1. Development and production need separate buckets, both without public access.
2. `SHELF_R2_ACCOUNT`, `SHELF_R2_BUCKET`, `SHELF_R2_KEY_ID` and `SHELF_R2_SECRET` stay on the API server. The key should reach one bucket only.
3. The ClamAV scanner has to be running, or uploads are refused.
4. CORS and exposing `ETag` matter to the website, not to the app.

The app accepts signed links only from `*.r2.cloudflarestorage.com`. If you move files to a custom domain, change `src/lib/storage-plan.ts`. More on [signed links](https://developers.cloudflare.com/r2/api/s3/presigned-urls/).

### 3. Oracle Cloud

[OCI Console](https://cloud.oracle.com/), with `../backend/docs/OCI_DEPLOYMENT.md` beside you.

1. `https://shelfhub.in` has a valid certificate and reaches Caddy → website (3000) → API (8080). Both ports stay private.
2. Cloudflare doesn't cache `/api/`.
3. The deployed website includes the proxy change above. A green build doesn't prove that it was deployed.
4. `https://shelfhub.in/api/shelf/health` answers. Use only this address for monitoring, so the database can sleep.

### 4. GitHub

This folder has no commits yet. When you decide to publish it as a private repository:

```sh
brew install gh && gh auth login --web && gh auth status
git remote -v                    # should print nothing
git add <the files you reviewed>
git diff --staged                # look for addresses, tokens and .env files
git commit
gh repo create OWNER/shelfhub_mobile --private --source=. --remote=origin --push
```

## Before a release

The mock can't prove these. Use a release build, a real Android phone, a real iPhone and a test account.

- [ ] Create an account, enter the emailed code, and land signed in
- [ ] Sign in, force-quit, reopen: still signed in
- [ ] Leave the app for more than 15 minutes, then like a note: no prompt
- [ ] Sign out, reopen: still signed out, and the old session no longer works
- [ ] Reset the password: open the emailed link on the phone, choose a new password in the app, then sign in with it. Open an old link too.
- [ ] A wrong password and a wrong code show their messages, not a setup error
- [ ] Google, if it is on: finish, cancel, and finish again with the app closed in the background
- [ ] Publish a small PDF and one over 8 MB, watch them pass the check, and open both
- [ ] Turn on airplane mode during a large upload, turn it off, and try again: it continues
- [ ] Open a PDF, a paid preview, a `shelfhub://notes/<id>` link and a shared comment
- [ ] Photograph three pages, turn one, make the PDF, publish it, and open the published note
- [ ] Report a note, answer the report with a moderator account, and read the answer under Activity
- [ ] Print a note on Android and with AirPrint
- [ ] Send a message with a file between two accounts, and open it

## Checks

```sh
npm run typecheck
npm run lint
npm test
npx expo-doctor
```

`npm test` runs the app's own API, session, upload and saving code against the mock. It doesn't render screens.
With the emulator free, `./"Open ShelfHub Demo.command" --test` and then `python3 scripts/android-smoke.py` drive the real interface.

## Where things live

| Path | What |
| --- | --- |
| `src/app` | Routes only. Each file renders a screen from `features`. |
| `src/features/discovery` | Feed, filters, note page, reader, `comments/` |
| `src/features/listings` | Sharing and editing, My listings, `exams.json` |
| `src/features/campus`, `pickup` | College materials, marketplace, pickups, maps and reports |
| `src/features/moderation` | Reporting, the moderators' workspace, and the image classifier that runs on the phone |
| `src/features/buddy` | Study Buddy: tips, moods and the saved choice |
| `modules/shelf-pdf` | A small native module: counts and draws the pages of a PDF on the phone |
| `src/features/account`, `members`, `ratings`, `messages`, `library` | Sign-in, profile, college; public profiles; stars; conversations; saved notes |
| `src/lib` | API client, secure session, uploads, file cache, settings, formatting |
| `src/ui` | Theme and shared controls |
| `scripts` | Mock, settings check, tests. None of it is in the app. |

`src/features/listings/exams.json` is a copy of the frontend's file. Copy it again when that one changes.

## Rules worth knowing

- The Neon Auth session is kept in Keychain or Keystore, under a key for its own Neon branch. The 15-minute API token stays in memory.
- Signed storage links never travel with the member's token, and never go into logs or caches.
- Signing out removes private queries, downloads and copies of picked files, and stops running uploads.
- Search runs on submit and queries stay fresh for five minutes, to keep the database asleep when nothing changes. Messages are checked every 30 seconds, only while someone is there.
- Photos and sample pages are screened on the phone with the website's own model, inside a hidden web view that exists only while it works. Nothing leaves the phone for that. The server scans again and has the last word.
- Every list uses `SearchBox` and `FilterBar` from `src/ui/filters.tsx`. A new list describes its filters as groups instead of drawing its own.
- Keep `predictiveBackGestureEnabled` off. React Native 0.88 handles back itself only on Android 16, so with it on, the back swipe closes the app on Android 13 to 15.
- Never point tests or the mock at a hosted database.
- Payments are on hold. Paid notes show their price and a preview, with no checkout.
