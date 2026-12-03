/* contract.ts and contract.schema.json are copies from the render API
 * (node_images_to_slideshow/src/). Never edit them here: change them
 * there, run its `pnpm contract`, and copy both files over. */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { contractJson, frameField, frameIndex } from "./contract";

const here = (name: string) => new URL(name, import.meta.url);

describe("the copied contract", () => {
  it("matches contract.schema.json exactly", () => {
    const pinned = readFileSync(here("contract.schema.json"), "utf8");

    expect(
      contractJson(),
      "contract.ts and contract.schema.json disagree: copy both again " +
        "from the render API instead of editing either one here",
    ).toBe(pinned);
  });

  it("imports nothing but zod", () => {
    const source = readFileSync(here("contract.ts"), "utf8");
    const imports = [...source.matchAll(/^import .* from "([^"]+)";$/gm)].map(
      (match) => match[1],
    );

    expect(imports).toEqual(["zod"]);
  });
});

/* Shotlify names the upload's form fields with these, and the API reads
 * the order back from them, so the two have to agree. */
describe("frame fields", () => {
  it("names frames with three digits, from 000", () => {
    expect([0, 1, 29].map(frameField)).toEqual([
      "frame-000",
      "frame-001",
      "frame-029",
    ]);
  });

  it("reads the index back from the name", () => {
    for (const index of [0, 7, 29, 999]) {
      expect(frameIndex(frameField(index))).toBe(index);
    }
  });
});
