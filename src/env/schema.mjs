// @ts-check
// First: must run before any zod schema is built (see the file).
import "../zodSetup.mjs";

import { z } from "zod";

import { isOrigin } from "./origin.mjs";

/**
 * Specify your server-side environment variables schema here.
 * This way you can ensure the app isn't built with invalid env vars.
 */
export const serverSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]),
});

/**
 * You can't destruct `process.env` as a regular object in the Next.js
 * middleware, so you have to do it manually here.
 * @type {{ [k in keyof z.input<typeof serverSchema>]: string | undefined }}
 */
export const serverEnv = {
  NODE_ENV: process.env.NODE_ENV,
};

/**
 * Specify your client-side environment variables schema here.
 * This way you can ensure the app isn't built with invalid env vars.
 * To expose them to the client, prefix them with `NEXT_PUBLIC_`.
 */
export const clientSchema = z.object({
  /* The render API's origin, trimmed. Unset, empty or blank all come out
   * as undefined (rendering off), so readers check one thing, never "". */
  NEXT_PUBLIC_RENDER_API_URL: z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || isOrigin(value), {
      message: "must be one origin like https://example.com",
    })
    .transform((value) => value || undefined),
});

/**
 * You can't destruct `process.env` as a regular object, so you have to do
 * it manually here. This is because Next.js evaluates this at build time,
 * and only used environment variables are included in the build.
 * @type {{ [k in keyof z.input<typeof clientSchema>]: string | undefined }}
 */
export const clientEnv = {
  NEXT_PUBLIC_RENDER_API_URL: process.env.NEXT_PUBLIC_RENDER_API_URL,
};
