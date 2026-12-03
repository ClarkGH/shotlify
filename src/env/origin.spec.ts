import { describe, expect, it } from "vitest";

import { isOrigin } from "./origin.mjs";

/* The same cases as the render API's src/config.spec.ts: the two repos
 * share this rule, so keep the lists the same. */
describe("isOrigin", () => {
  it.each([
    "http://localhost:4000",
    "https://render.example.com",
    "https://render.example.com:8443",
    "http://127.0.0.1:4000",
    "http://[::1]:4000",
  ])("takes %s", (raw) => {
    expect(isOrigin(raw)).toBe(true);
  });

  it.each([
    ["a trailing slash", "http://localhost:4000/"],
    ["a path", "https://render.example.com/jobs"],
    ["a query", "https://render.example.com?x=1"],
    ["a wildcard host", "https://*.example.com"],
    ["another scheme", "ftp://render.example.com"],
    ["no scheme", "render.example.com"],
    ["two origins", "https://a.example.com https://b.example.com"],
    ["a CSP injection", "https://a.example.com; script-src *"],
    ["uppercase (the browser lowercases it)", "https://Render.example.com"],
    ["a default port spelled out", "https://render.example.com:443"],
    ["an empty string", ""],
  ])("refuses %s", (_, raw) => {
    expect(isOrigin(raw)).toBe(false);
  });
});
