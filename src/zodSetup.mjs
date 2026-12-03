// @ts-check
/* zod 4 compiles object parsers with `new Function` when it can, and finds
 * out by trying once. Our CSP blocks eval, so the try fails quietly, but
 * the browser still reports a script-src violation for it. jitless skips
 * both: no compiling and no probe. Parsing is a bit slower, which doesn't
 * matter for a handful of small responses.
 *
 * zod checks this when a schema is built, not when it parses, so this has
 * to run before any z.object() exists. That's why it's its own module,
 * imported first by pages/_app.tsx and by env/schema.mjs. `pnpm smoke`
 * fails on any CSP violation, so a schema built too early shows up there. */
import { z } from "zod";

z.config({ jitless: true });
