import { describe, expect, it } from "vitest";

import { clientSchema } from "./schema.mjs";

const renderApi = (raw: string | undefined) =>
  clientSchema.parse({ NEXT_PUBLIC_RENDER_API_URL: raw })
    .NEXT_PUBLIC_RENDER_API_URL;

describe("NEXT_PUBLIC_RENDER_API_URL", () => {
  it.each([
    ["unset", undefined],
    ["empty", ""],
    ["blank", "   "],
  ])("is undefined when %s, never an empty string", (_, raw) => {
    expect(renderApi(raw)).toBeUndefined();
  });

  it("keeps an origin, trimmed", () => {
    expect(renderApi(" http://localhost:4000 ")).toBe("http://localhost:4000");
  });

  it("refuses anything that isn't one origin", () => {
    expect(
      clientSchema.safeParse({
        NEXT_PUBLIC_RENDER_API_URL: "http://localhost:4000/",
      }).success,
    ).toBe(false);
  });
});
