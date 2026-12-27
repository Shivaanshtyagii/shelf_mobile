@AGENTS.md

## ShelfHub repositories

This is the Expo app. Its siblings are `shelf_frontend` (website and the `/api/shelf` proxy this app calls), `shelf_backend` (Spring API) and `shelfhub-admin` (console). A branch or merge here does not update them.

## Working in a cloud session

- Run `npm ci` first. Check with `npm run typecheck`, `npm run lint` and `npm test`. `npm run mock-api` serves sample data without credentials.
- No phone or emulator is attached. Say which behaviour still needs checking on a device.
- Push a feature branch and open a pull request. **Merging to `main` updates the preview app** once this repository is connected to the Expo project: `.eas/workflows/preview.yml` publishes an over-the-air update, or builds a new APK when native code or native configuration changed. No Expo token is needed here.
- The owner allows Claude to merge into `main` in this repository only. Merge after typecheck, lint, tests and the pull request's CI pass, then report what changed and how to see it on the phone. Leave a pull request open and ask first when a change is risky, unfinished or not what was requested. This does not cover production builds, store releases or the sibling repositories.
- An update appears after the app is fully closed and reopened, sometimes twice. A new APK must be installed from its page at https://expo.dev/accounts/shivansh7974/projects/shelfhub/builds.
- The free Expo plan has a small build and workflow allowance. Group native changes, and don't start extra builds.
- Public settings live in Expo's `preview` and `production` environments, not in `eas.json`. Production builds and store releases need the owner's approval.
