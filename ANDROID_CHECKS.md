# ShelfHub Android handoff

## Open the demo on this Mac

Double-click **Open ShelfHub Demo.command** in Finder. Keep its Terminal window open. It uses the Android SDK, Pixel_8 emulator, Expo Go 58 and synthetic data. Sign in with `riya@example.com` and `shelfhub` for a seeded profile. Do not enter real credentials. No env file is required for the demo. Restart the demo server to reset its in-memory data. The native PDF renderer and real OAuth callback require a compatible development build.

The launcher uses local ports 8796 (mock) and 8097 (Metro) with adb reverse. It ignores dotenv, sets all three public URLs explicitly and disables live Google sign-in. The standard developer mock on 8787 is separate. If Expo shows an older screen, close the demo Terminal, close Expo Go on the emulator, then relaunch. Only one emulator should be active.

## Repeat the Android smoke test

Use a dedicated emulator. This test types dummy credentials, changes a mock bookmark and signs out. Start it on Discover. In one Terminal run the following from shelfhub_mobile.

```sh
"./Open ShelfHub Demo.command" --test
```

In another Terminal in the same directory run the following.

```sh
python3 scripts/android-smoke.py
```

The test uses local ports 8797 and 8098 and checks the Expo Go accessibility tree. It leaves the morning demo's database untouched. The emulator may take several minutes on first startup. If the test is interrupted, return to Discover and repeat. Stop the test server with Control-C.

## Engineering checks

```sh
export PATH="$HOME/.nvm/versions/node/v22.24.0/bin:$PATH"
npm run typecheck
npm run lint
npm test
node --import ./scripts/test-setup.mjs --test scripts/tests/upload-session.test.mjs
```

The initial Pixel 8 run passed Discover, mock sign-in, note detail, add and remove bookmark, Saved, sign-out and the guest library. Typecheck and lint passed and the expanded local suite passed 56 tests. The Android run and the Node suite exercise different layers. Node uses test doubles for native modules.

Codex fixed late request success after cancellation or timeout, added PDF part and storage destination checks against the Spring source, and bound in-flight uploads and reusable receipts to the originating account. The new regression test originally observed two parts sent when signing out after the first. It now observes one part, a cleared receipt, and fresh complete uploads on account changes.

These checks do not verify deployed OCI routing, real Google redirects, Neon sessions, private R2 access, ClamAV or iOS. Consult MOBILE_STATUS.md for Claude's implementation progress and MOBILE_INTEGRATION.md for the production proxy issue. Rerun checks after further changes.

At 05:36 IST the Pixel 8 smoke test passed again with the expanded mock and Campus tab. Android automation now enters password keys individually, waits for the signed-in profile and uses a separate Metro instance with fast refresh disabled. The production proxy and external providers remain unverified. The 05:37 demo was started with CI=1 so Claude's edits cannot interrupt the running preview. A cold launch resolved a transient hot-reload error during concurrent edits. The emulator showed Discover, Campus, Saved and You. Codex fixed the optional message list props and verified the added profile, college and message routes with typecheck, lint and 56 passing tests.

For the follow-up check, the detached demo launcher started at 05:37 has PID 89232. When ready to refresh the demo after further edits, verify its command and working directory before stopping that launcher only with TERM. Its exit trap closes its two servers. Launch "./Open ShelfHub Demo.command" again from shelfhub_mobile with CI=1 for a stable preview, and confirm on the emulator. Leave unrelated user processes alone, especially the pre-existing 8787 server. Opening the launcher while a preview is running reuses the existing local servers.
