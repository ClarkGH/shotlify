// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { StrictMode, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  type createRenderClient,
  type RenderClient,
  type RenderState,
} from "./client";
import { percent, sameView, useRender } from "./useRender";

const ORIGIN = "http://localhost:4000";

const factory = () => {
  const made: { client: RenderClient; to: (s: RenderState) => void }[] = [];
  const make = vi.fn<typeof createRenderClient>((options) => {
    const client: RenderClient = {
      state: { kind: "idle" },
      start: vi.fn(() => true),
      resume: vi.fn(() => false),
      retry: vi.fn(() => true),
      reset: vi.fn(),
      forget: vi.fn(),
      dispose: vi.fn(),
    };
    made.push({ client, to: options.onChange });
    return client;
  });
  return { make, made };
};

describe("percent and sameView", () => {
  it("rounds progress to a whole percent", () => {
    expect([0, 0.004, 0.005, 0.5, 1, null].map(percent))
      .toEqual([0, 0, 1, 50, 100, null]);
  });

  it("skips upload ticks that don't change the percent", () => {
    const at = (progress: number | null): RenderState =>
      ({ kind: "uploading", progress });

    expect(sameView(at(0.101), at(0.104))).toBe(true);
    expect(sameView(at(0.101), at(0.11))).toBe(false);
    expect(sameView(at(null), at(null))).toBe(true);
    expect(sameView({ kind: "idle" }, { kind: "idle" })).toBe(false);
  });
});

describe("useRender", () => {
  it("is unavailable, and makes no client, without an origin", () => {
    const { make } = factory();
    const { result } = renderHook(() => useRender(undefined, make));

    expect(result.current.available).toBe(false);
    expect(make).not.toHaveBeenCalled();
    expect(() => result.current.create([new Blob(["a"])])).not.toThrow();
  });

  it("makes a client for the origin and resumes a saved job", () => {
    const { make, made } = factory();
    const { result } = renderHook(() => useRender(ORIGIN, make));

    expect(result.current.available).toBe(true);
    expect(make.mock.calls[0]?.[0].origin).toBe(ORIGIN);
    expect(made[0]?.client.resume).toHaveBeenCalledTimes(1);
  });

  it("passes the user's actions to the client", () => {
    const { make, made } = factory();
    const { result } = renderHook(() => useRender(ORIGIN, make));
    const frames = [new Blob(["a"])];

    result.current.create(frames);
    result.current.retry();
    result.current.edit();
    result.current.downloaded();

    const client = made[0]?.client;
    expect(client?.start).toHaveBeenCalledWith(frames, null);
    expect(client?.retry).toHaveBeenCalledTimes(1);
    expect(client?.reset).toHaveBeenCalledTimes(1);
    expect(client?.forget).toHaveBeenCalledTimes(1);
  });

  it("passes the song along with the frames", () => {
    const { make, made } = factory();
    const { result } = renderHook(() => useRender(ORIGIN, make));
    const frames = [new Blob(["a"])];
    const song = new Blob(["OggS"]);

    result.current.create(frames, song);

    expect(made[0]?.client.start).toHaveBeenCalledWith(frames, song);
  });

  it("follows the client's state", () => {
    const { make, made } = factory();
    const { result } = renderHook(() => useRender(ORIGIN, make));

    act(() => made[0]?.to({ kind: "rendering", id: "x" }));

    expect(result.current.state).toEqual({ kind: "rendering", id: "x" });
  });

  it("disposes the client on unmount", () => {
    const { make, made } = factory();
    const { unmount } = renderHook(() => useRender(ORIGIN, make));

    unmount();

    expect(made[0]?.client.dispose).toHaveBeenCalledTimes(1);
  });

  it("leaves one live client after StrictMode's double mount", () => {
    const { make, made } = factory();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <StrictMode>{children}</StrictMode>
    );
    const { result } = renderHook(() => useRender(ORIGIN, make),
      { wrapper });

    const live = made.filter(({ client }) =>
      vi.mocked(client.dispose).mock.calls.length === 0);
    expect(live).toHaveLength(1);
    result.current.retry();
    expect(live[0]?.client.retry).toHaveBeenCalledTimes(1);
  });
});
