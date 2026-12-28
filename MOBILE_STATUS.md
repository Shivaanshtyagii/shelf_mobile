# ShelfHub mobile status

2026-12-28. All fifteen parity features are written, tested against the mock, and the main ones tried on a real Android phone. The backend (`1e2c708`) and website (`0ce04a3`) changes are on their `main` branches. A merge doesn't show that they are deployed: check `https://shelfhub.in/mobile-auth/reset` and the like count on a note.

A later pass on the same day fixed ten follow-up items, such as missing chat messages, following by username and files overwriting each other. They are tested against the mock but **not yet tried on a phone**. The phone results below are from before that pass.

## Do these first

1. **Release in this order: backend, website, app.** The app's password reset email now leads to `/mobile-auth/reset`. Until the website serves that page, the link leads nowhere. `.env.production.local` already has accounts and Google switched on, so this matters for the next build.
2. **The app needs a new native build.** This version added native code, so an over-the-air update can't deliver it.
3. **Work through "Before a release"** in README, especially on an iPhone. The iOS side has only been bundled.

## Checklist

"Phone" means tried on a Moto G64 with Android 15, against the local mock.

| # | Feature | State | Evidence |
| --- | --- | --- | --- |
| 1 | Report notes | Done | Phone: sent, shown as pending under Activity, answered by a moderator. Backend test. |
| 2 | Photos to PDF | Done | Phone: three gallery photos, one turned, one moved, made into a PDF and published. The camera button wasn't tried. |
| 3 | Content screening | Done | Phone: the website's own model checked pages 1, 4 and 7, also with release code. Limits, refusals and fallbacks: tests. |
| 4 | Moderation workspace | Done | Phone: approved a listing, answered a report. Refusals, takedowns, appeals and photos: tests. College requests: not tried. |
| 5 | PDF preview before upload | Done | Phone: scrolling, page count and size. A locked and a damaged PDF each get their own message. |
| 6 | Maps and pickup places | Done, suggestions unverified | Phone: map preview. Google's address suggestions need a key, so they have never run. |
| 7 | Share comments | Done | Phone: a link to a reply opened its thread and scrolled to it. |
| 8 | Note likes | Done | Phone: a cold link shows the count to a guest. Backend test for guests, readers and authors. |
| 9 | Password reset in the app | Done, real email unverified | Phone: asked, opened the link, changed the password, signed in with it. The used link was refused. |
| 10 | Campus covers | Done | Phone |
| 11 | Message avatars | Done | Phone: inbox and conversation |
| 12 | Photo gallery | Done | Phone: swiping and double-tap zoom. Pinching with two fingers and sharing weren't tried. |
| 13 | My listings | Done | Phone: details and a moderator's reason. Publishing a draft and closing an item: tests. |
| 14 | Printing | Done | Phone: Android's print screen opens and returns. Nothing was printed. AirPrint: not run. |
| 15 | Study Buddy | Done | Phone: tips and sleep. Preferences: tests. |

## Results

| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run lint` | Pass |
| `npm test` | 153 pass, 0 fail. It was 83 before this work and 112 before the follow-up. |
| `npx expo-doctor`, `npx expo install --check` | 20 of 20, up to date |
| `npm run check-env -- production` | Passes. Accounts and Google are on. |
| `npx expo export -p android -p ios` | Both bundles built, also after the follow-up. |
| Android native build | Debug build for arm64 works. A full release build stopped because the disk was full. Release JavaScript inside the debug build works. |
| iOS native build | **Not run.** This Mac has no Xcode. The PDF page code was compiled and run on macOS with good, locked and damaged files. |
| Website | Typecheck and build pass, 46 tests pass |
| Backend, `mvn verify` | 132 pass, on a throwaway local PostgreSQL |
| Neon, R2, ClamAV, `shelfhub.in` | **Not contacted** |

## Not finished or not verified

- **External settings.** Links to `https://shelfhub.in/notes/…` open the browser until `SHELF_ANDROID_CERT_SHA256` and `SHELF_APPLE_TEAM_ID` are set on the website. Address suggestions need a Google key and quotas. README has the steps.
- **Real services.** Real reset emails, uploads over 8 MB to R2, the server's own content scan and Google sign-in weren't part of this round.
- **Photos are saved through the share sheet.** There is no "save to gallery" button, because that needs a photo permission that Google Play restricts.
- **Reported items show only their cover** to a moderator, with a notice. The API doesn't say how many photos there are.
- **`/u/<username>` links** need a new Android build. The website lists them for iPhones since `0ce04a3`, once its team ID is set.
- **Lists of moderation work** show the oldest 100 of each kind, which is the server's limit. More appear as they are decided.
- **Paid notes** still show a price and a preview, with no checkout.
- `npm install` reports 7 vulnerabilities (5 moderate, 2 high), the same as before.

## Faults found on the phone and fixed

- A PDF whose file name had a space didn't open in the Android viewer.
- The image classifier's page didn't build without `react-native-web`, so files silently fell back to the server's check. In a release build its model would also have loaded as separate files. It is now one file inside the app.
- Five page pictures of one PDF downloaded it five times at once and could break it. They now share one download.
- Picked files could be deleted while their form was still open.
- Study Buddy's animation never stopped, which kept the screen redrawing. It now rests.
- Small covers without a picture were square and blank.

## What changed

- **Backend:** `activity.likes` and `activity.liked` on notes, the listing's title and place on reports, the item's place on pickups, and the kind and date on saved notes. All are additions, with no migration.
- **Website:** `/mobile-auth/reset`, the two `/.well-known/` pages for app links, and the log filter that keeps reset tokens out.
- **App, new:** `modules/shelf-pdf`; `src/features/moderation` and `buddy`; `listings/{attachments,photo-pages,listing-details,pages}`; `pickup/{pickup-map,place-field}`; `messages/peer-avatar`; `account/reset-password`; `src/lib/{pdf,pdf-writer,photos-to-pdf,moderation,classifier,places,links,reset-link,print-pdf,private-image}`; `src/ui/{gallery,sheet,pdf-view,pdf-screen}`; the routes `report`, `moderation` and `reset-password`.
- **App, native settings:** camera permission, and links to `shelfhub.in/notes`, `/members` and `/u`.
- **Tests:** `scripts/tests/{screening,parity}.test.mjs`, and a larger mock with a moderator account, `mod@example.com`.

## Settings

| Name | Development | Production | Where to find it |
| --- | --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | `http://localhost:8080/api` | `https://shelfhub.in/api/shelf` | Already in the templates |
| `EXPO_PUBLIC_WEB_URL` | `http://localhost:3000` | `https://shelfhub.in` | Already in the templates |
| `EXPO_PUBLIC_AUTH_URL` | Development branch | Production branch | Neon Console → branch → Auth → base URL |
| `EXPO_PUBLIC_PROXY_BEARER` | Not needed | `true` once the proxy change is live | |
| `EXPO_PUBLIC_GOOGLE_AUTH` | `false` | `true` once a real Google sign-in has worked | |
| `EXPO_PUBLIC_GOOGLE_PLACES` | `false` | `false` until quotas are set | |
| `EXPO_PUBLIC_GOOGLE_MAPS_KEY` | Empty | A restricted key | Google Cloud → Credentials |

None of these is a secret. README has the commands.

## Risks to know about

- The app sends the website's address as `Origin` to Neon Auth. Neon accepts it, but it doesn't prove that a request came from the app.
- Screening on the phone is a first filter that a changed app could skip. The server's scan and the moderators decide.
- A photo the phone can't check waits for a moderator. A PDF it can't check goes to the server's scan, as on the website.
- Google sign-in details are in `GOOGLE_AUTH_HANDOFF.md`.
