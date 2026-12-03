import { describe, expect, it } from "vitest";

import { type RenderState } from "./client";
import { ErrorCode } from "./contract";
import { announcement, RENDER_COPY, renderMessage } from "./copy";

const ID = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";

const every: RenderState[] = [
  { kind: "uploading", progress: 0.5 },
  { kind: "queued", id: ID },
  { kind: "rendering", id: ID },
  { kind: "done", id: ID, expiresAt: 1 },
  { kind: "failed", id: ID, error: "render_timeout" },
  { kind: "lost", id: ID },
  { kind: "unreachable", id: ID },
  { kind: "rejected", error: "queue_full", retrying: true },
  { kind: "rejected", error: "queue_full", retrying: false },
  { kind: "rejected", error: "network", retrying: false },
];

describe("renderMessage", () => {
  it("has nothing to say while idle (the privacy line shows)", () => {
    expect(renderMessage({ kind: "idle" })).toBeNull();
  });

  it.each(every)("has a title and detail for %o", (state) => {
    const message = renderMessage(state);

    expect(message?.title.trim()).toBeTruthy();
    expect(message?.detail.trim()).toBeTruthy();
  });

  it("never shows a number (no limits in public copy)", () => {
    const text = [
      ...every.map((state) => {
        const message = renderMessage(state);
        return `${message?.title} ${message?.detail}`;
      }),
      ...Object.values(RENDER_COPY),
    ].join(" ");

    expect(text).not.toMatch(/\d/);
  });

  it("keeps every refusal but queue_full generic", () => {
    const generic = renderMessage({ kind: "rejected", error: "internal",
      retrying: false });

    for (const error of ErrorCode.options.filter((e) => e !== "queue_full")) {
      expect(renderMessage({ kind: "rejected", error, retrying: false }))
        .toEqual(generic);
    }
  });

  it("says it's trying again only while the retry waits", () => {
    const waiting = renderMessage({ kind: "rejected", error: "queue_full",
      retrying: true });
    const after = renderMessage({ kind: "rejected", error: "queue_full",
      retrying: false });

    expect(waiting?.detail).not.toBe(after?.detail);
  });

  it("speaks only the title while things move along", () => {
    for (const state of every.filter((s) =>
      ["uploading", "queued", "rendering", "done"].includes(s.kind))) {
      expect(announcement(state)).toBe(renderMessage(state)?.title);
    }
  });

  it("speaks title and detail once the render stopped", () => {
    expect(announcement({ kind: "lost", id: ID })).toBe(
      "That slideshow is gone. Your frames are still here. " +
        "Try creating it again.",
    );
  });

  it("speaks a change of detail under the same title", () => {
    const waiting = announcement({ kind: "rejected", error: "queue_full",
      retrying: true });
    const after = announcement({ kind: "rejected", error: "queue_full",
      retrying: false });

    expect(waiting).not.toBe(after);
  });

  it("says nothing while idle", () => {
    expect(announcement({ kind: "idle" })).toBeNull();
  });

  it("never names an error code", () => {
    for (const error of ErrorCode.options) {
      const message = renderMessage({ kind: "rejected", error,
        retrying: false });
      expect(`${message?.title} ${message?.detail}`).not.toContain(error);
    }
  });
});
