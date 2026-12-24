import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  type fetchJobStatus,
  type StatusResult,
  type SubmitResult,
  type submitJob,
} from "./api";
import { createRenderClient, type RenderState } from "./client";
import { DEFAULT_SETTINGS } from "./contract";
import {
  backoffDelay,
  GIVE_UP_MS,
  MAX_FULL_WAIT_MS,
  POLL_MS,
} from "./poll";
import { JOB_KEY, type JobStorage } from "./session";

const ORIGIN = "http://localhost:4000";
const ID = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
const FRAMES = [new Blob(["a"]), new Blob(["b"])];
const UPLOAD = {
  frames: FRAMES, music: null, settings: DEFAULT_SETTINGS,
};

const job = (
  status: "queued" | "rendering" | "done" | "failed",
  extra: object = {},
): StatusResult => ({
  kind: "ok",
  job: { id: ID, status, error: null, expiresAt: null, ...extra },
});

const setup = (saved: Record<string, string> = {}) => {
  const items = new Map(Object.entries(saved));
  const storage: JobStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };

  let finishUpload: (result: SubmitResult) => void = () => undefined;
  let reportProgress: (progress: number | null) => void = () => undefined;
  const abortUpload = vi.fn(() => finishUpload({ ok: false,
    error: "aborted" }));
  const submit = vi.fn<typeof submitJob>((_origin, _frames, onProgress) => {
    reportProgress = onProgress;
    return {
      result: new Promise<SubmitResult>((resolve) => {
        finishUpload = resolve;
      }),
      abort: abortUpload,
    };
  });

  const answers: StatusResult[] = [];
  const fetchStatus = vi.fn<typeof fetchJobStatus>(() =>
    Promise.resolve(answers.shift() ?? { kind: "error" }),
  );

  const states: RenderState[] = [];
  const client = createRenderClient({
    origin: ORIGIN,
    onChange: (state) => states.push(state),
    storage,
    submit,
    fetchStatus,
    now: () => Date.now(),
  });

  return {
    client,
    states,
    items,
    submit,
    fetchStatus,
    abortUpload,
    answers,
    finish: async (result: SubmitResult) => {
      finishUpload(result);
      await vi.advanceTimersByTimeAsync(0);
    },
    progress: (value: number | null) => reportProgress(value),
  };
};

const after = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("a render that works", () => {
  it("goes uploading → queued → rendering → done", async () => {
    const t = setup();
    t.answers.push(job("rendering"), job("rendering"),
      job("done", { expiresAt: 99 }));

    expect(t.client.start(UPLOAD)).toBe(true);
    t.progress(0.5);
    await t.finish({ ok: true, id: ID });
    await after(POLL_MS);
    await after(POLL_MS);
    await after(POLL_MS);

    expect(t.states).toEqual([
      { kind: "uploading", progress: 0 },
      { kind: "uploading", progress: 0.5 },
      { kind: "queued", id: ID },
      // the second "rendering" answer changes nothing, so no new state
      { kind: "rendering", id: ID },
      { kind: "done", id: ID, expiresAt: 99 },
    ]);
    expect(t.submit).toHaveBeenCalledWith(ORIGIN,
      UPLOAD, expect.any(Function));
  });

  it("saves the job id once the API accepts, and keeps it when done",
    async () => {
      const t = setup();
      t.answers.push(job("done", { expiresAt: 99 }));

      t.client.start(UPLOAD);
      expect(t.items.has(JOB_KEY)).toBe(false);
      await t.finish({ ok: true, id: ID });
      expect(t.items.get(JOB_KEY)).toBe(ID);

      await after(POLL_MS);
      expect(t.client.state.kind).toBe("done");
      expect(t.items.get(JOB_KEY)).toBe(ID);
    });

  it("stops checking once the job is done", async () => {
    const t = setup();
    t.answers.push(job("done"));

    t.client.start(UPLOAD);
    await t.finish({ ok: true, id: ID });
    await after(POLL_MS * 10);

    expect(t.fetchStatus).toHaveBeenCalledTimes(1);
  });
});

describe("start", () => {
  it("refuses no frames", () => {
    const t = setup();

    expect(t.client.start({ ...UPLOAD, frames: [] })).toBe(false);
    expect(t.submit).not.toHaveBeenCalled();
  });

  it.each([
    ["uploading", () => Promise.resolve()],
    ["queued", (t: ReturnType<typeof setup>) =>
      t.finish({ ok: true, id: ID })],
  ])("refuses a second job while %s", async (_, reach) => {
    const t = setup();
    t.client.start(UPLOAD);
    await reach(t);

    expect(t.client.start(UPLOAD)).toBe(false);
    expect(t.submit).toHaveBeenCalledTimes(1);
  });

  it("can start again after a job finished", async () => {
    const t = setup();
    t.answers.push(job("done"));
    t.client.start(UPLOAD);
    await t.finish({ ok: true, id: ID });
    await after(POLL_MS);

    expect(t.client.start(UPLOAD)).toBe(true);
    expect(t.items.has(JOB_KEY)).toBe(false);
  });
});

describe("an upload the API refuses", () => {
  it("is rejected with the code, frame and wait, and makes no job",
    async () => {
      const t = setup();
      t.client.start(UPLOAD);
      await t.finish({ ok: false, error: "queue_full",
        retryAfterSeconds: 30 });
      await after(POLL_MS * 5);

      expect(t.client.state).toEqual({
        kind: "rejected",
        error: "queue_full",
        retryAfterSeconds: 30,
        retrying: true,
      });
      expect(t.fetchStatus).not.toHaveBeenCalled();
      expect(t.items.has(JOB_KEY)).toBe(false);
    });

  it("keeps the frame index the API named", async () => {
    const t = setup();
    t.client.start(UPLOAD);
    await t.finish({ ok: false, error: "unsupported_type", index: 1 });

    expect(t.client.state).toEqual({
      kind: "rejected",
      error: "unsupported_type",
      index: 1,
      retrying: false,
    });
  });
});

describe("a full queue", () => {
  const full = (retryAfterSeconds?: number): SubmitResult => ({
    ok: false,
    error: "queue_full",
    ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }),
  });

  it("is tried once more by itself, after Retry-After", async () => {
    const t = setup();
    t.client.start(UPLOAD);
    await t.finish(full(30));
    expect(t.client.state).toMatchObject({ kind: "rejected",
      retrying: true });

    await after(30_000 - 1);
    expect(t.submit).toHaveBeenCalledTimes(1);
    await after(1);
    expect(t.submit).toHaveBeenCalledTimes(2);
    expect(t.submit.mock.calls[1]?.[1]).toEqual(UPLOAD);
    expect(t.client.state.kind).toBe("uploading");
  });

  it("sends the same song again on the automatic retry", async () => {
    const t = setup();
    const song = new Blob(["OggS"]);
    t.client.start({ ...UPLOAD, music: song });
    await t.finish(full(5));
    await after(5_000);

    expect(t.submit.mock.calls[0]?.[1]).toEqual({ ...UPLOAD, music: song });
    expect(t.submit.mock.calls[1]?.[1].music).toBe(song);
  });

  it("leaves a second full queue to the user", async () => {
    const t = setup();
    t.client.start(UPLOAD);
    await t.finish(full(5));
    await after(5_000);
    await t.finish(full(5));
    await after(60_000);

    expect(t.client.state).toMatchObject({ kind: "rejected",
      retrying: false });
    expect(t.submit).toHaveBeenCalledTimes(2);
  });

  it("gives a user's Create a fresh automatic retry", async () => {
    const t = setup();
    t.client.start(UPLOAD);
    await t.finish(full(5));
    await after(5_000);
    await t.finish(full(5)); // the automatic one, used up
    t.client.start(UPLOAD);
    await t.finish(full(5));

    expect(t.client.state).toMatchObject({ retrying: true });
  });

  it.each([
    ["no Retry-After", undefined],
    ["a wait longer than it will sit through", MAX_FULL_WAIT_MS / 1000 + 1],
  ])("isn't retried with %s", async (_, seconds) => {
    const t = setup();
    t.client.start(UPLOAD);
    await t.finish(full(seconds));
    await after(MAX_FULL_WAIT_MS * 2);

    expect(t.client.state).toMatchObject({ retrying: false });
    expect(t.submit).toHaveBeenCalledTimes(1);
  });

  it("only retries queue_full, never another refusal", async () => {
    const t = setup();
    t.client.start(UPLOAD);
    await t.finish({ ok: false, error: "internal", retryAfterSeconds: 1 });
    await after(10_000);

    expect(t.client.state).toMatchObject({ retrying: false });
    expect(t.submit).toHaveBeenCalledTimes(1);
  });

  it("cancels the waiting retry on reset", async () => {
    const t = setup();
    t.client.start(UPLOAD);
    await t.finish(full(5));
    t.client.reset();
    await after(10_000);

    expect(t.submit).toHaveBeenCalledTimes(1);
    expect(t.client.state).toEqual({ kind: "idle" });
  });
});

describe("forget", () => {
  it("drops the saved job but leaves the state alone", async () => {
    const t = setup();
    t.answers.push(job("done", { expiresAt: 99 }));
    t.client.start(UPLOAD);
    await t.finish({ ok: true, id: ID });
    await after(POLL_MS);
    const seen = t.states.length;

    t.client.forget();

    expect(t.items.has(JOB_KEY)).toBe(false);
    expect(t.client.state.kind).toBe("done");
    expect(t.states).toHaveLength(seen);
  });
});

describe("a job that ends badly", () => {
  it("is failed with the API's reason, and forgotten", async () => {
    const t = setup();
    t.answers.push(job("failed", { error: "render_timeout",
      expiresAt: 5 }));
    t.client.start(UPLOAD);
    await t.finish({ ok: true, id: ID });
    await after(POLL_MS);

    expect(t.client.state).toEqual({ kind: "failed", id: ID,
      error: "render_timeout" });
    expect(t.items.has(JOB_KEY)).toBe(false);
  });

  it("is lost when the API doesn't know it, and forgotten", async () => {
    const t = setup();
    t.answers.push(job("rendering"), { kind: "not_found" });
    t.client.start(UPLOAD);
    await t.finish({ ok: true, id: ID });
    await after(POLL_MS);
    await after(POLL_MS);

    expect(t.client.state).toEqual({ kind: "lost", id: ID });
    expect(t.items.has(JOB_KEY)).toBe(false);
    await after(POLL_MS * 5);
    expect(t.fetchStatus).toHaveBeenCalledTimes(2);
  });
});

describe("status checks that fail", () => {
  it("back off 2s, 4s, 8s, 16s, 30s, then give up as unreachable",
    async () => {
      const t = setup();
      t.client.start(UPLOAD);
      await t.finish({ ok: true, id: ID });
      await after(POLL_MS); // first check: error (no answers queued)

      const waits = [1, 2, 3, 4, 5].map(backoffDelay);
      for (const [i, wait] of waits.entries()) {
        await after(wait - 1);
        expect(t.fetchStatus).toHaveBeenCalledTimes(i + 1);
        await after(1);
        expect(t.fetchStatus).toHaveBeenCalledTimes(i + 2);
      }

      expect(waits.reduce((sum, wait) => sum + wait)).toBe(GIVE_UP_MS);
      expect(t.client.state).toEqual({ kind: "unreachable", id: ID });
      await after(GIVE_UP_MS);
      expect(t.fetchStatus).toHaveBeenCalledTimes(6);
      expect(t.items.get(JOB_KEY)).toBe(ID);
    });

  it("start over at 2s after a check works again", async () => {
    const t = setup();
    t.answers.push({ kind: "error" }, { kind: "error" }, job("rendering"),
      { kind: "error" });
    t.client.start(UPLOAD);
    await t.finish({ ok: true, id: ID });
    await after(POLL_MS); // error 1
    await after(backoffDelay(1)); // error 2
    await after(backoffDelay(2)); // rendering
    expect(t.client.state.kind).toBe("rendering");
    await after(POLL_MS); // error, counted from 1 again

    expect(t.fetchStatus).toHaveBeenCalledTimes(4);
    await after(backoffDelay(1));
    expect(t.fetchStatus).toHaveBeenCalledTimes(5);
  });

  it("retry() checks the same job again, right away", async () => {
    const t = setup();
    t.client.start(UPLOAD);
    await t.finish({ ok: true, id: ID });
    await after(POLL_MS + GIVE_UP_MS);
    expect(t.client.state.kind).toBe("unreachable");
    const before = t.fetchStatus.mock.calls.length;

    t.answers.push(job("done"));
    expect(t.client.retry()).toBe(true);
    await after(0);

    expect(t.fetchStatus).toHaveBeenCalledTimes(before + 1);
    expect(t.client.state).toEqual({ kind: "done", id: ID,
      expiresAt: null });
  });

  it("retry() does nothing unless unreachable", () => {
    const t = setup();

    expect(t.client.retry()).toBe(false);
  });
});

describe("resume", () => {
  it("checks the saved job right away after a reload", async () => {
    const t = setup({ [JOB_KEY]: ID });
    t.answers.push(job("rendering"));

    expect(t.client.resume()).toBe(true);
    expect(t.client.state).toEqual({ kind: "queued", id: ID });
    await after(0);

    expect(t.fetchStatus).toHaveBeenCalledTimes(1);
    expect(t.client.state).toEqual({ kind: "rendering", id: ID });
  });

  it("does nothing with no saved job, or one that isn't a job id", () => {
    expect(setup().client.resume()).toBe(false);
    expect(setup({ [JOB_KEY]: "../x" }).client.resume()).toBe(false);
  });

  it("only runs from idle", () => {
    const t = setup({ [JOB_KEY]: ID });
    t.client.start(UPLOAD);

    expect(t.client.resume()).toBe(false);
  });
});

describe("reset", () => {
  it("aborts an upload, ignores its late answer, and goes idle",
    async () => {
      const t = setup();
      t.client.start(UPLOAD);
      t.client.reset();
      await t.finish({ ok: true, id: ID });
      await after(POLL_MS);

      expect(t.abortUpload).toHaveBeenCalledTimes(1);
      expect(t.client.state).toEqual({ kind: "idle" });
      expect(t.fetchStatus).not.toHaveBeenCalled();
      expect(t.items.has(JOB_KEY)).toBe(false);
    });

  it("stops polling and forgets the job", async () => {
    const t = setup();
    t.client.start(UPLOAD);
    await t.finish({ ok: true, id: ID });
    t.client.reset();
    await after(POLL_MS * 5);

    expect(t.fetchStatus).not.toHaveBeenCalled();
    expect(t.items.has(JOB_KEY)).toBe(false);
  });

  it("ignores a status answer that lands after it", async () => {
    const t = setup();
    let answer: (result: StatusResult) => void = () => undefined;
    t.fetchStatus.mockImplementationOnce(
      () => new Promise((resolve) => (answer = resolve)),
    );
    t.client.start(UPLOAD);
    await t.finish({ ok: true, id: ID });
    await after(POLL_MS); // check in flight
    t.client.reset();
    answer(job("done"));
    await after(0);

    expect(t.client.state).toEqual({ kind: "idle" });
  });
});

describe("dispose", () => {
  it("stops everything without another state, and keeps the saved id",
    async () => {
      const t = setup();
      t.client.start(UPLOAD);
      await t.finish({ ok: true, id: ID });
      const seen = t.states.length;

      t.client.dispose();
      await after(POLL_MS * 5);

      expect(t.fetchStatus).not.toHaveBeenCalled();
      expect(t.states).toHaveLength(seen);
      expect(t.items.get(JOB_KEY)).toBe(ID);
      expect(t.client.start(UPLOAD)).toBe(false);
      expect(t.client.resume()).toBe(false);
    });
});
