import { describe, expect, it } from "vitest";

import {
  clearJobId,
  JOB_KEY,
  type JobStorage,
  loadJobId,
  saveJobId,
} from "./session";

const ID = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";

const memoryStorage = (start: Record<string, string> = {}) => {
  const items = new Map(Object.entries(start));
  const storage: JobStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
  return { storage, items };
};

const broken: JobStorage = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
  removeItem: () => {
    throw new Error("SecurityError");
  },
};

describe("the saved job id", () => {
  it("saves, loads and clears", () => {
    const { storage, items } = memoryStorage();

    saveJobId(storage, ID);
    expect(items.get(JOB_KEY)).toBe(ID);
    expect(loadJobId(storage)).toBe(ID);

    clearJobId(storage);
    expect(loadJobId(storage)).toBeNull();
  });

  it.each([
    ["a path", "../../etc"],
    ["an uppercase id", ID.toUpperCase()],
    ["an empty string", ""],
  ])("drops %s instead of loading it", (_, raw) => {
    const { storage, items } = memoryStorage({ [JOB_KEY]: raw });

    expect(loadJobId(storage)).toBeNull();
    expect(items.has(JOB_KEY)).toBe(false);
  });

  it("does nothing, and never throws, without storage", () => {
    expect(() => saveJobId(null, ID)).not.toThrow();
    expect(() => clearJobId(null)).not.toThrow();
    expect(loadJobId(null)).toBeNull();
  });

  it("never throws when storage is switched off or full", () => {
    expect(() => saveJobId(broken, ID)).not.toThrow();
    expect(() => clearJobId(broken)).not.toThrow();
    expect(loadJobId(broken)).toBeNull();
  });
});
