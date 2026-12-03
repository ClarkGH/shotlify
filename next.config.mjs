// @ts-check
import { contentSecurityPolicy } from "./src/csp.mjs";

/**
 * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation.
 * This is especially useful for Docker builds.
 */
!process.env.SKIP_ENV_VALIDATION && (await import("./src/env/server.mjs"));

/* Production only; what it allows and why is in src/csp.mjs. */
const csp = contentSecurityPolicy(
  process.env.NEXT_PUBLIC_RENDER_API_URL?.trim(),
);

/** @type {import("next").NextConfig} */
const config = {
  async headers() {
    if (process.env.NODE_ENV !== "production") return [];
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
        ],
      },
    ];
  },
  reactStrictMode: true,
  /* If trying out the experimental appDir, comment the i18n config out
   * @see https://github.com/vercel/next.js/issues/41980 */
  i18n: {
    locales: ["en"],
    defaultLocale: "en",
  },
  /* Images are the user's own data and blob URLs, so the optimizer has
   * nothing to do. Turning it off makes /_next/image return 404. */
  images: {
    unoptimized: true,
  },
};
export default config;
