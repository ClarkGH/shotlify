import { describe, expect, it } from "vitest";

import { contentSecurityPolicy } from "./csp.mjs";

const directive = (policy: string, name: string) =>
  policy.split("; ").find((part) => part.startsWith(`${name} `));

describe("contentSecurityPolicy", () => {
  it("allows only the page's own origin when the render API is unset", () => {
    for (const unset of [undefined, ""]) {
      const policy = contentSecurityPolicy(unset);

      expect(directive(policy, "connect-src")).toBe("connect-src 'self'");
      expect(directive(policy, "media-src")).toBe(
        "media-src 'self' data: blob:",
      );
    }
  });

  it("adds the render API to connect-src and media-src only", () => {
    const api = "https://render.example.com";
    const policy = contentSecurityPolicy(api);

    expect(directive(policy, "connect-src")).toBe(`connect-src 'self' ${api}`);
    expect(directive(policy, "media-src")).toBe(
      `media-src 'self' data: blob: ${api}`,
    );
    expect(policy.split(api)).toHaveLength(3);
  });

  it("never allows inline or eval'd code", () => {
    const policy = contentSecurityPolicy("https://render.example.com");

    expect(policy).not.toContain("unsafe-inline");
    expect(policy).not.toContain("unsafe-eval");
    expect(directive(policy, "script-src")).toBe("script-src 'self'");
  });

  it.each([
    ["a path", "https://render.example.com/jobs"],
    ["an injected directive", "https://a.example.com; script-src *"],
    ["a wildcard", "https://*.example.com"],
  ])("refuses %s instead of writing it into the header", (_, raw) => {
    expect(() => contentSecurityPolicy(raw)).toThrow(
      /NEXT_PUBLIC_RENDER_API_URL must be one origin/,
    );
  });
});
