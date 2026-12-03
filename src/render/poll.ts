/* How often to ask about a job, and how to back off when asking fails. */

/* Between status checks while a job is queued or rendering. */
export const POLL_MS = 2_000;

/* The longest wait between checks after errors. */
export const MAX_BACKOFF_MS = 30_000;

/* Errors for this long in a row, and the client stops and says the API
 * can't be reached (with a Retry). */
export const GIVE_UP_MS = 60_000;

/* The longest Retry-After the client waits out by itself after queue_full
 * (once). Longer than this, the user decides when to try again. */
export const MAX_FULL_WAIT_MS = 2 * 60_000;

/* The wait after the nth failure in a row: 2s, 4s, 8s, 16s, then 30s. */
export const backoffDelay = (failures: number): number => {
  if (!Number.isInteger(failures) || failures < 1) {
    throw new RangeError(
      `backoffDelay needs a whole number of failures from 1, ` +
        `got ${failures}`,
    );
  }
  return Math.min(POLL_MS * 2 ** (failures - 1), MAX_BACKOFF_MS);
};
