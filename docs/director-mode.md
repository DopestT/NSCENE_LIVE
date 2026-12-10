# NSCENE Director Mode

Route: `/director` (web). Native builds show a notice.

- **Clock:** one master audio element. Four muted camera videos stay loaded and follow it
  (`src/director/sync.ts`). Switching cameras only changes which video is visible.
- **Cuts:** a list of `{atMs, camera}` against the audio clock (`src/director/timeline.ts`).
- **Saving:** browser `localStorage`, keyed by user id or `guest`. No server sync and no
  rendered video file export.
- **Media:** synthetic test files from `scripts/generate-director-test-media.sh`. Real footage
  must be authorized, share a common start point, and be at least as long as the master audio.

## Testing

    npm run verify            # unit tests and typecheck
    npm run build
    node e2e/director.e2e.js  # needs Playwright (chromium, webkit) on NODE_PATH; not a repo dependency

The browser test records, saves, reloads, replays, seeks and deletes a cut on five screen
profiles. It checks media clocks, not audible output or decoded frames, and has not been run
on physical phones.

Known failure: at 320px wide the site header's SEARCH / SIGN IN / Create row overflows by
58px on every route. This predates Director Mode.

## Limits

- Cuts saved as a guest do not move to an account after sign-in.
- The test media is publicly served from `public/director/test` wherever this branch is deployed.
