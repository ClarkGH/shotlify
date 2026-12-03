// @ts-check
/* Content Security Policy, sent by next.config.mjs in production only:
 * dev's hot reload needs eval. Builds use webpack (see package.json)
 * because its pages-router output has no inline scripts, so 'self' works
 * without nonces and pages stay static. Frames and uploads are data: and
 * blob: URLs, so img and media allow both. The render API's origin, when
 * set, is the only other place the page may fetch from or play video from. */
import { isOrigin } from "./env/origin.mjs";

/**
 * @param {string | undefined} renderApiOrigin unset or "" = rendering off
 * @returns {string} the header value
 */
export const contentSecurityPolicy = (renderApiOrigin) => {
  /* Checked again here: SKIP_ENV_VALIDATION skips the env schema, and a raw
   * value would otherwise be written straight into the header. */
  if (renderApiOrigin && !isOrigin(renderApiOrigin)) {
    throw new Error(
      `NEXT_PUBLIC_RENDER_API_URL must be one origin like ` +
        `https://example.com, got "${renderApiOrigin}"`,
    );
  }
  const api = renderApiOrigin ? ` ${renderApiOrigin}` : "";

  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    `media-src 'self' data: blob:${api}`,
    "font-src 'self'",
    `connect-src 'self'${api}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
};
