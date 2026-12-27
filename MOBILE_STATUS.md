# ShelfHub mobile status

2026-12-27. The app code is finished apart from the gaps listed below. **It isn't ready to release.** Signed-in features can't work in production until the website's new proxy is deployed. The only hosted check so far is starting Google sign-in on the development branch. `GOOGLE_AUTH_HANDOFF.md` has the latest on Google.

## Do these first

1. **See it:** double-click `Open ShelfHub Demo.command`, then sign in as `riya@example.com` / `shelfhub`. An older demo may still be running without a window. If you don't see a Campus tab, or the app looks old, follow "See it now" in README.
2. **Finish Google sign-in:** follow "Next steps" in `GOOGLE_AUTH_HANDOFF.md`. It starts with freeing disk space.
3. **Deploy the proxy:** `frontend/src/app/api/shelf/[...path]/route.ts` accepts bearer tokens now, but it isn't live.
4. **Work through "Before a release"** in README on real phones.

## What has been checked

| Level | Result |
| --- | --- |
| Types and lint | `npm run typecheck` and `npm run lint` pass |
| Automated tests | `npm test`: 83 pass, 0 fail. A later run on a full disk failed two upload tests with `ENOSPC`. They run the app's real API, session, upload and saving code against the local mock. Native modules are replaced by stand-ins, and no screen is rendered. |
| Bundles | `npx expo export --clear -p android -p ios` builds both (1,945 and 1,943 modules). This proves that the code compiles, not that it runs. A search for the mock's sign-in, ports and test marker found none of them in either bundle. |
| Package versions | `npx expo install --check`: up to date |
| Android emulator | Codex's smoke test passed at 05:36 on Pixel_8 in Expo Go: feed, sign-in, note, save, sign-out. **The code has changed since, and the test wasn't repeated.** It doesn't cover upload, campus, messages, pickup, college or profile. |
| iOS simulator or iPhone | Not run |
| Development build (PDF viewer, `shelfhub://` return) | Android build failed: the disk filled while unpacking the NDK |
| Neon development branch, Google | Works: the owner signed in with a real account on an Android phone in Expo Go, 2026-12-27. |
| R2, ClamAV, `shelfhub.in` | Not contacted |

Before any change: typecheck and lint passed, with 16 tests.

These were refused by this session's permissions, so please run them:

```sh
npx expo-doctor
npm run check-env -- production
npm run export:release
./"Open ShelfHub Demo.command" --test     # then, in a second window: python3 scripts/android-smoke.py
```

The rules behind `check-env` are tested, but the command itself has never been run. The bundles were built without explicit settings, and I didn't open or look for private env files. Use `export:release` for a build with known settings.

## Settings

| Name | Development | Production | Where to find it |
| --- | --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | `http://localhost:8080/api` | `https://shelfhub.in/api/shelf` | Already in the templates |
| `EXPO_PUBLIC_WEB_URL` | `http://localhost:3000` | `https://shelfhub.in` | Already in the templates |
| `EXPO_PUBLIC_AUTH_URL` | Development branch | Production branch | Neon Console → branch → Auth → base URL |
| `EXPO_PUBLIC_PROXY_BEARER` | Not needed | `false` | `true` once the proxy change is live |
| `EXPO_PUBLIC_GOOGLE_AUTH` | `false` | `false` | `true` once a real Google sign-in has worked |

None of these is a secret. Copy `.env.development.example` or `.env.production.example`. README has the commands.

## Features and the routes they use

"Member" means a signed-in Shelf account, sent as a bearer token. In production, every Member row waits for the proxy change. **Journey** means that the app's own code for it runs against the mock in the tests. **Rules** means that only its logic is tested. **None** means it is only typechecked, linted and bundled.

| Feature | Method and route | Sends | Access | Tests |
| --- | --- | --- | --- | --- |
| Email sign-up, code, sign-in, sign-out | Neon Auth `/sign-up/email`, `/email-otp/*`, `/sign-in/email` and its session routes | Name, email, password, code | Needs the Auth URL | Journey |
| Password reset | Opens the website | – | Guest | None |
| Google | Neon Auth `/sign-in/social` | Provider and return address | Off by setting | Journey, with a pretend browser |
| Discover, search, filters | GET `/explore` | Query, offset | Guest | Journey, Rules |
| Note, reader | GET `/notes/{id}`, `/notes/{id}/download`, `/published/{id}/file` | – | Guest. A paid note gives a preview, except to its owner. | Journey |
| Like, save, follow topic | PUT `/notes/{id}/like`, `/bookmark`, `/follow` | `enabled` | Member | Save: Journey. Like: Rules. Follow: None |
| Saved notes | GET `/saved-notes` | Offset | Member | Journey |
| Comments, replies, mentions | GET, POST, PUT, DELETE `/notes/{id}/comments…` | Content, parent | Reading: guest. Writing: member | Posting: Journey. Threads and mentions: Rules |
| Upload up to 8 MiB, and photos | POST `/assets?kind=` | Form with the file | Member, `capabilities.assets` | Journey |
| Larger PDFs, up to 256 MiB | POST `/documents`, `/uploads/1/urls`, PUT to storage, POST `/uploads/1/complete`, GET `/documents/{id}` | Sizes, parts, ETags | Member, `capabilities.assets` | Journey |
| Drafts, publishing, editing | POST `/listings/check-text`, `/listings`, PUT `/listings/{id}` | Listing and revision | Owner | Journey |
| My listings, delete | GET `/listings/mine`, `/listings/mine/counts`, `/listings/{id}`, DELETE `/listings/{id}` | Status, page | Owner | None for the screen |
| Campus and marketplace | GET `/campus`, `/marketplace/catalog` | Scope and its filters | Guest | Rules |
| Public profile, follow | GET `/members/{id}`, PUT `/members/{id}/follow` | `enabled` | Reading: guest. Follow: member | None |
| Star ratings | PUT `/notes/{id}/rating`, `/members/{id}/rating` | Stars, text | Member the server allows | None |
| Messages and files | `/messages…` | Body, attachment, filename | Member | Journey |
| Pickup | GET, POST `/pickup`, POST `/pickup/{id}` | Status, place, time | Buyer or seller | Rules |
| Report an item, my reports | POST `/moderation/listings/{id}/reports`, GET `/moderation/mine` | Reason | Member | None |
| Profile and photo | `/auth/me`, `/account/profile`, `/account/profile/photo` | Fields and version | Member | Rules |
| College | `/account/college-verification…`, `/institutions/catalog…` | Email and code, or ID proof | Member | None |

Errors: the app answers 401 with one new token and one retry. A second 401 is shown as a setup fault. Neon ending the session signs the phone out. 403, 409, 429, 502, timeouts and being offline each have their own message.

## What is still blocked

**Signed-in use in production.** The fixed proxy is written and tested but not deployed. The old one ignores bearer tokens, refuses writes without the website's `Origin` and turns Spring's 401 into 502. The mock can play either, and tests cover both. Copying the website's cookies or faking its `Origin` would get around it, but would also defeat its CSRF protection. So release builds show accounts as unavailable.

**Google.** Neon refuses `shelfhub://`, so the website's `/mobile-auth/return` passes the one-time verifier to the app. The app and the page are built and tested against the mock. A real consent, the page's deployment and a native build are still missing.

## Known gaps

- Notes can't be reported from the app, only marketplace items. Both app stores expect reporting for member content, so settle this before submitting.
- Turning photos or scans into a PDF works only on the website.
- A note opened from a cold link has no like button until the API returns `activity.likes` and `activity.liked`.
- Pickup places are typed. There is no map.
- Material covers on Campus are a drawn sheet, and message avatars are initials.
- Print and the moderators' queue exist only on the website.
- Payments are on hold. Paid notes show a price and a preview, with no checkout.

## Risks to know about

- The app sends the website's address as `Origin` to Neon Auth, as it did before this work. Neon accepts it, but it doesn't prove that a request came from the app. It is never sent to the Shelf API.
- Photos aren't checked on the phone. The app tells the server so, and each one waits for a person to review it. Expect a longer review queue.
- `npm install` reported 7 vulnerabilities (5 moderate, 2 high). I didn't look into them or run `npm audit fix`.
- Store ownership of `in.shelfhub.app` hasn't been checked.

## Faults fixed

- Release builds offered sign-in through a proxy that can't carry it. They now explain why accounts are off.
- An answer that arrived after cancelling or a timeout could count as a success (Codex).
- Signing out during a large upload let more parts go out (Codex).
- Refreshing a listing in the background could change its revision under an open form and hide an edit conflict.
- An open note page kept its old text after its owner edited it.
- Message checks could stay paused after coming back to a conversation.
- All fourteen Literata fonts were bundled. Two are now, which saves about 3 MB.

## Files

- **New:** `src/features/{campus,members,messages,pickup,ratings}`; the sharing and editing files in `src/features/listings`; profile, college and Google return in `src/features/account`; `src/lib/{environment,request,google,uploads,pick-files,route-id,use-debounced}.ts`; `src/ui/{field,page,bad-link}.tsx`; their routes in `src/app`; `scripts/{check-env,test-setup,test-native}.mjs`; `scripts/tests`; two env templates.
- **Rewritten:** `scripts/mock-api.mjs`, `README.md`, `.env.example`, this file.
- **Changed:** `src/lib/{config,errors,tokens,session,api,note-files,query-client}.ts`; sign-in and You; Saved; the note page, reader, likes and filters; tabs and icons; `src/app/_layout.tsx`; `app.json`; `package.json` and its lockfile; `.gitignore`.
- **From Codex:** `src/lib/storage-plan.ts` and its test, `src/lib/request-lifecycle.test.ts`, `scripts/tests/upload-session.test.mjs`, `scripts/android-smoke.py`, `Open ShelfHub Demo.command`, `ANDROID_CHECKS.md`, and fixes in uploads, API and messages.
- **Native packages added:** `expo-document-picker`, `expo-image-picker`, `expo-web-browser`, `expo-network`. Development builds made before this need rebuilding once. The Expo Go demo doesn't.

For Google and bearer support, `../frontend` also changed: the proxy, `/mobile-auth/return`, `next.config.ts` and their tests. The handoff has no record of a deployment.
