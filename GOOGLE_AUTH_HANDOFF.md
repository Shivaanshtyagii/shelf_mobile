# Google sign-in handoff

Updated 2026-12-27, about 14:05, by Claude Code. The owner authorized edits across the workspace.

**Update, about 14:40:** a bug that blocked every Google sign-in in Expo Go is fixed. `sign-in.tsx` detected Expo Go with `Constants.executionEnvironment`, which this Expo Go (SDK 58) reports as `"bare"`, so Google was sent back to `shelfhub://`. It now uses `isRunningInExpoGo()` from `expo`. Checked on the Pixel_8 emulator with a fake code: Google's page opens, the website's return page reopens the app, and Neon refuses the code with a visible error. After the fix, 83 mobile tests, typecheck and lint pass on Node 22. The 41 web tests and web typecheck pass. About 9 GB of disk is free. Start the emulator with `-gpu swiftshader_indirect`; with the default graphics it crashed when Chrome opened. The owner then signed in with a real Google account on a Moto G64 (Android 15, Expo Go 58.0.7, USB with `adb reverse`) and reported that it works. Still to check: staying signed in after a restart, and sign-out. Use a USB phone rather than the emulator, which overloads this 8 GB laptop. The disk and "not checked" notes below are from before this.

**State:** the code is ready to try. Nobody has completed a real Google sign-in yet. The Mac's disk is full, which blocks the web build and the native build.

Rules that still apply: preserve concurrent work and local env values. Never print tokens, verifiers or secrets. Commits, deployments and spending need the owner's approval. Never automate Google credentials or consent.

## Next steps

1. **Free disk space** (owner). About 230 MB is left. See "Blockers".
2. **Restart Metro and the website** with the commands below. Metro runs with `CI=1`, so it doesn't watch files and may still serve the code from before this session.
3. **Sign in** (owner). In Expo Go on the emulator: You → Sign in → Continue with Google, then choose the Google account and approve.
4. **Verify the account.** The You tab should show the member's name, which comes from `/auth/me`. Close and reopen the app: still signed in. Sign out and reopen: signed out. Then cancel a sign-in once.
5. Run the web build and the full mobile tests again, and record the results here.

## How it works

1. The app posts to Neon Auth `/sign-in/social` and keeps the challenge cookie in SecureStore for 10 minutes.
2. The system browser opens Google. Google returns to Neon, and Neon returns to `<website>/mobile-auth/return`. Neon refuses `shelfhub://` as a callback (403), so the website has to be in between.
3. That page sends only the one-time verifier to a fixed address: `shelfhub://auth/google`. On `localhost` in development, `?preview=expo` sends it to `exp://127.0.0.1:8081/--/auth/google` instead.
4. The app redeems the verifier together with its challenge at `/get-session`. Neon's own SDK uses the same call.

## Done in this session

| Change | Where |
| --- | --- |
| Next's dev server no longer logs the return address, which carries the verifier | `frontend/next.config.ts` |
| First tests for the return page: fixed destinations, bad input, preview limits, caching, logging | `frontend/tests/mobile-return.test.mjs` |
| Fixed: Android can deliver the old link again when the app is reopened from recents. A signed-in member would have seen "Google sign-in didn't finish". | `src/lib/google.ts`, `src/features/account/google-return.tsx` |
| Link handling moved out of the route file so that tests can reach it | `src/lib/google.ts`, `src/app/+native-intent.tsx` |
| Mock accepts both callback addresses, each with its own fixed destination. It refused the preview one before. | `scripts/mock-api.mjs` |
| Seven new tests: sign-out during a sign-in, during a slow save (email and Google), Expo preview, cold return with one exchange, repeated link, link routing | `scripts/tests/session.test.mjs`, `scripts/test-native.mjs` |

## Results

| Check | Result |
| --- | --- |
| Mobile tests | 83 of 83 passed. After the disk filled, 81 passed and two upload tests failed with `ENOSPC`. The code was the same in both runs. |
| Sign-out regression | With the old save code put back temporarily, both slow-save tests failed. The fix was restored. |
| Mobile typecheck and lint | Pass on the final code |
| Web tests | 41 of 41 pass |
| Web typecheck | Passes with `--incremental false`. The normal command couldn't write its cache on the full disk. |
| Web production build | **Not run.** The disk filled first. |
| Native Android build | **Failed**: no space left while unpacking NDK 27.1.12297006. Log: `.expo/native-google-build.log` |
| Google started on the real development branch | Checked earlier by Codex: 200, challenge cookies, on to accounts.google.com |
| Google consent, real session, `/auth/me` | **Not done** |
| Emulator, live ports, git status | **Not checked.** This session wasn't allowed to run `adb`, `curl`, `lsof` or `git`. |
| Ordinary demo stays separate | Read, not run: the launcher sets Google to `false`, ignores env files, and uses ports 8796 and 8097 |

## Blockers

- **Disk.** Free space fell from 3.3 GB to about 230 MB while the native build was running. Nothing was deleted. `frontend/.next` is 1.7 GB of generated files and can be removed once the website's dev server is stopped. The native build needs several GB more than that.
- **Google consent.** Only the owner can do it.

## Restart commands

Check what is running first. Leave Spring (8080) alone if it answers.

```sh
lsof -nP -iTCP -sTCP:LISTEN | grep -E ':(3000|8080|8081) '
curl -i http://localhost:8080/api/health

# Website, from frontend/
npm run dev:neon

# App, from shelfhub_mobile/
npx expo start --go --localhost --port 8081 --clear

# Emulator. adb is in ~/Library/Android/sdk/platform-tools
adb reverse tcp:8080 tcp:8080
adb reverse tcp:3000 tcp:3000
adb reverse tcp:8081 tcp:8081
adb shell am start -a android.intent.action.VIEW -d exp://127.0.0.1:8081 -p host.exp.exponent
```

The preview only works with Metro on port 8081 and the website on `http://localhost:3000`.

## Left for production

No hosted service was contacted or changed in this session.

1. Commit, review and deploy the website with the bearer proxy and `/mobile-auth/return`. Confirm the deployed revision, not just a green build.
2. On Neon's production branch: `https://shelfhub.in` as a trusted domain, and the owner's own Google client. Neon's shared Google keys are for development only. The redirect address in Google Cloud is `<production Neon Auth base URL>/callback/google`.
3. Check that Cloudflare and any Caddy access log don't record the query of `/mobile-auth/return`. The checked-in Caddyfile has no access log.
4. Only then set `EXPO_PUBLIC_PROXY_BEARER=true` and `EXPO_PUBLIC_GOOGLE_AUTH=true` for release, and build again.
5. Test the `shelfhub://` return in a native build, on Android and iOS. Expo Go doesn't exercise it.
