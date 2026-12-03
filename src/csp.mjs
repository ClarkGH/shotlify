// @ts-check
/* What each part allows, and why: docs/csp.md. */
import { isOrigin } from "./env/origin.mjs";

/**
 * @param {string | undefined} renderApiOrigin
 * @returns {string}
 */
export const contentSecurityPolicy = (renderApiOrigin) => {
  // Checked again: SKIP_ENV_VALIDATION would let a raw value into the header.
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
