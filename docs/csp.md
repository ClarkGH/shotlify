# Content Security Policy

The production site sends a Content Security Policy on every page. It's built in [src/csp.mjs](../src/csp.mjs) and sent by [next.config.mjs](../next.config.mjs). (`pnpm dev` doesn't send it: hot reload needs `eval`.)

## What the page may do

- **Scripts and styles come only from Shotlify itself.** No inline scripts, no `eval`, no third-party scripts.
- **Talk to one other place: the render API.** Its origin, from `NEXT_PUBLIC_RENDER_API_URL`, is the only extra entry, in `connect-src` (uploads and status checks) and `media-src` (playing the video). Without it, nothing extra is allowed and the Create button stays off.
- **Images and video can be `data:` and `blob:` URLs,** because your videos and frames never leave the browser until you create a slideshow.
- **No frames, plugins or form posts elsewhere,** and no one can put Shotlify in a frame.

The API's origin has to be exactly one `http(s)` origin. Anything else (a path, a wildcard, a second value) stops the build, and the policy builder checks it again so a skipped env check can't write something else into the header.

Builds use webpack (`--webpack`), because its output has no inline scripts, so the policy works without nonces.

## Why zod runs without eval

zod 4 can compile its parsers with `new Function`, and tests whether it's allowed by trying once. The policy blocks it, so the test fails quietly, but the browser still reports a violation. [src/zodSetup.mjs](../src/zodSetup.mjs) turns that off.

zod decides when a schema is built, not when it's used, so the setting has to load before any schema exists:

```mermaid
flowchart LR
  Z[zodSetup.mjs: no eval] --> APP[_app.tsx, first import]
  Z --> SCH[env/schema.mjs, first import]
  SCH --> ENV[env/client.mjs]
  ENV --> WS[Workspace]
  C[render/contract.ts: schemas built when imported] --> WS
  SMOKE[pnpm smoke: fails on any violation] -.catches a slip.-> Z
```

## How it's checked

- `pnpm smoke` builds the site, loads it in Chromium with the policy on, and fails on a console error, on any policy violation (including ones the page catches itself), or if an injected inline script runs.
- `pnpm a11y` drags frames with the policy on, since the drag ghost is positioned from JavaScript.
- [csp.spec.ts](../src/csp.spec.ts) checks each part of the policy, and that a bad API origin is refused.
