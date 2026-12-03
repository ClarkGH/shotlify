// @ts-check
/* Exactly one http(s) origin (scheme, host, port) and nothing else. A path,
 * a trailing slash or a wildcard would make the CSP looser than meant, or
 * never match. The render API has the same rule in src/config.ts (for
 * ALLOWED_ORIGIN), with the same test cases: change one, change both. */

/* Real host names and IP addresses only. The URL parser itself accepts
 * "https://*.vercel.app", so a wildcard has to be refused here. */
const HOST = /^(?:[a-z0-9-]+(?:\.[a-z0-9-]+)*|\[[0-9a-f:.]+\])$/i;

/** @param {string} raw @returns {boolean} */
export const isOrigin = (raw) => {
  try {
    const url = new URL(raw);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      HOST.test(url.hostname) &&
      url.origin === raw
    );
  } catch {
    return false;
  }
};
