// @ts-check
/* The render API's config.ts has the same rule and test cases: change one,
 * change both. */

/* The URL parser accepts "https://*.vercel.app", so wildcards are refused
 * here. */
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
