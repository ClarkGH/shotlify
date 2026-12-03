import { describe, expect, it } from "vitest";

import { backoffDelay, GIVE_UP_MS, MAX_BACKOFF_MS, POLL_MS } from "./poll";

describe("backoffDelay", () => {
  it("doubles from the poll interval, then holds at the cap", () => {
    expect([1, 2, 3, 4, 5, 6, 20].map(backoffDelay)).toEqual([
      2_000, 4_000, 8_000, 16_000, 30_000, 30_000, 30_000,
    ]);
  });

  it("starts at the normal poll interval and never passes the cap", () => {
    expect(backoffDelay(1)).toBe(POLL_MS);
    expect(backoffDelay(1_000)).toBe(MAX_BACKOFF_MS);
  });

  it("gives up after more than one full wait at the cap", () => {
    expect(GIVE_UP_MS).toBeGreaterThan(MAX_BACKOFF_MS);
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "refuses %s failures",
    (failures) => {
      expect(() => backoffDelay(failures)).toThrow(RangeError);
    },
  );
});
