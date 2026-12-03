// @ts-check
/* zod 4 probes for eval with `new Function`, which our CSP reports as a
 * violation. It probes when a schema is built, so this must load first
 * (see docs/csp.md). */
import { z } from "zod";

z.config({ jitless: true });
