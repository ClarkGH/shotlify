export const POLL_MS = 2_000;
export const MAX_BACKOFF_MS = 30_000;
/* Errors for this long in a row, and the page says the API can't be
 * reached. */
export const GIVE_UP_MS = 60_000;
/* The longest Retry-After the client waits out by itself after
 * queue_full. */
export const MAX_FULL_WAIT_MS = 2 * 60_000;

/* 2s, 4s, 8s, 16s, then 30s. */
export const backoffDelay = (failures: number): number => {
  if (!Number.isInteger(failures) || failures < 1) {
    throw new RangeError(
      `backoffDelay needs a whole number of failures from 1, ` +
        `got ${failures}`,
    );
  }
  return Math.min(POLL_MS * 2 ** (failures - 1), MAX_BACKOFF_MS);
};
