import { describe, expect, it, vi } from "vitest";

import {
  fetchJobStatus,
  parseRetryAfter,
  readSubmitAnswer,
  submitJob,
  UPLOAD_TIMEOUT_MS,
  videoUrl,
  withTimeout,
  type XhrLike,
} from "./api";
import { DEFAULT_SETTINGS, Settings } from "./contract";

const ORIGIN = "http://localhost:4000";
const ID = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";

type XhrEvent = ProgressEvent<XMLHttpRequestEventTarget>;
const progressEvent = (fields: Partial<ProgressEvent>) =>
  fields as unknown as XhrEvent;

class FakeXhr implements XhrLike {
  method = "";
  url = "";
  body: FormData | undefined;
  status = 0;
  responseText = "";
  headers: Record<string, string> = {};
  withCredentials = true;
  timeout = 0;
  aborted = false;
  onload: XhrLike["onload"] = null;
  onerror: XhrLike["onerror"] = null;
  ontimeout: XhrLike["ontimeout"] = null;
  onabort: XhrLike["onabort"] = null;
  upload: XhrLike["upload"] = { onprogress: null };

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }

  send(body: FormData) {
    this.body = body;
  }

  abort() {
    this.aborted = true;
    this.onabort?.(progressEvent({}));
  }

  getResponseHeader(name: string) {
    return this.headers[name] ?? null;
  }

  answer(status: number, body: unknown, headers = {}) {
    this.status = status;
    this.responseText = JSON.stringify(body);
    this.headers = headers;
    this.onload?.(progressEvent({}));
  }
}

const frames = (count: number) =>
  Array.from(
    { length: count },
    (_, i) => new Blob([`jpeg ${i}`], { type: "image/jpeg" }),
  );

const upload = (
  count = 2,
  music: Blob | null = null,
  settings: Settings = DEFAULT_SETTINGS,
) => {
  const xhr = new FakeXhr();
  const onProgress = vi.fn();
  const call = submitJob(ORIGIN, { frames: frames(count), music, settings },
    onProgress, () => xhr);
  return { xhr, onProgress, ...call };
};

describe("submitJob", () => {
  it("posts every frame, named by its position, without credentials", () => {
    const { xhr } = upload(3);

    expect(xhr.method).toBe("POST");
    expect(xhr.url).toBe(`${ORIGIN}/jobs`);
    expect(xhr.withCredentials).toBe(false);
    expect([...(xhr.body?.keys() ?? [])]).toEqual([
      "frame-000",
      "frame-001",
      "frame-002",
      "settings",
    ]);
  });

  it("sends the settings as one JSON text field", () => {
    const settings = { secondsPerFrame: 3, transition: "circleopen" } as const;
    const { xhr } = upload(1, null, settings);

    const sent = xhr.body?.get("settings");
    if (typeof sent !== "string") throw new Error("settings isn't text");
    expect(Settings.parse(JSON.parse(sent))).toEqual(settings);
  });

  it("adds the song as one more part, after the frames", async () => {
    const song = new Blob(["OggS"], { type: "audio/ogg" });
    const { xhr } = upload(2, song);

    expect([...(xhr.body?.keys() ?? [])])
      .toEqual(["frame-000", "frame-001", "music", "settings"]);
    const sent = xhr.body?.get("music");
    expect(sent instanceof Blob ? await sent.text() : null).toBe("OggS");
  });

  it("sends no music part without a song", () => {
    const { xhr } = upload(1);

    expect(xhr.body?.has("music")).toBe(false);
  });

  it("gives up on an upload that never finishes", () => {
    const { xhr } = upload();

    expect(xhr.timeout).toBe(UPLOAD_TIMEOUT_MS);
    expect(xhr.timeout).toBeGreaterThan(0);
  });

  it("keeps the frames in order", async () => {
    const { xhr } = upload(3);
    const texts = await Promise.all(
      ["frame-000", "frame-001", "frame-002"].map((field) =>
        (xhr.body?.get(field) as Blob).text(),
      ),
    );

    expect(texts).toEqual(["jpeg 0", "jpeg 1", "jpeg 2"]);
  });

  it("reports progress from 0 to 1, or null when unknown", () => {
    const { xhr, onProgress } = upload();
    const progress = xhr.upload.onprogress;

    progress?.(progressEvent({ lengthComputable: true, loaded: 25,
      total: 100 }));
    progress?.(progressEvent({ lengthComputable: true, loaded: 120,
      total: 100 }));
    progress?.(progressEvent({ lengthComputable: false, loaded: 5,
      total: 0 }));

    expect(onProgress.mock.calls).toEqual([[0.25], [1], [null]]);
  });

  it("resolves with the new job's id", async () => {
    const { xhr, result } = upload();
    xhr.answer(202, { id: ID, status: "queued" });

    await expect(result).resolves.toEqual({ ok: true, id: ID });
  });

  it("resolves with the API's code when it refuses", async () => {
    const { xhr, result } = upload();
    xhr.answer(400, { error: "unsupported_type", index: 1 });

    await expect(result).resolves.toEqual({
      ok: false,
      error: "unsupported_type",
      index: 1,
    });
  });

  it.each([
    ["a network error", "onerror"],
    ["a timeout", "ontimeout"],
  ] as const)("resolves with network on %s", async (_, handler) => {
    const { xhr, result } = upload();
    xhr[handler]?.(progressEvent({}));

    await expect(result).resolves.toEqual({ ok: false, error: "network" });
  });

  it("resolves with aborted after abort()", async () => {
    const { xhr, result, abort } = upload();
    abort();

    expect(xhr.aborted).toBe(true);
    await expect(result).resolves.toEqual({ ok: false, error: "aborted" });
  });
});

describe("readSubmitAnswer", () => {
  it("passes Retry-After through only with queue_full", () => {
    expect(
      readSubmitAnswer(503, '{"error":"queue_full"}', "12"),
    ).toEqual({ ok: false, error: "queue_full", retryAfterSeconds: 12 });
    expect(
      readSubmitAnswer(500, '{"error":"internal"}', "12"),
    ).toEqual({ ok: false, error: "internal" });
  });

  it.each([
    ["a 202 without a valid id", 202, '{"id":"../x","status":"queued"}'],
    ["a 202 that isn't JSON", 202, "<html>"],
    ["an error code the contract doesn't have", 400, '{"error":"nope"}'],
    ["an error page that isn't JSON", 502, "<html>Bad gateway</html>"],
    ["a message instead of a code", 500, '{"error":"Error at /srv/x"}'],
    ["no status at all", 0, ""],
  ])("calls %s a bad response", (_, status, text) => {
    expect(readSubmitAnswer(status, text, null)).toEqual({
      ok: false,
      error: "bad_response",
    });
  });
});

describe("parseRetryAfter", () => {
  it.each([
    ["12", 12],
    [" 0 ", 0],
    ["Wed, 21 Oct 2026 07:28:00 GMT", undefined],
    ["-5", undefined],
    ["1.5", undefined],
    ["", undefined],
    [null, undefined],
  ])("reads %j as %j", (header, seconds) => {
    expect(parseRetryAfter(header)).toBe(seconds);
  });
});

const respond = (status: number, body: unknown) =>
  vi.fn<typeof fetch>().mockResolvedValue(
    new Response(typeof body === "string" ? body : JSON.stringify(body), {
      status,
    }),
  );

const status = (fetchFn: typeof fetch, signal = new AbortController().signal) =>
  fetchJobStatus(ORIGIN, ID, signal, fetchFn);

describe("fetchJobStatus", () => {
  const job = { id: ID, status: "rendering", error: null, expiresAt: null };

  it("asks for the job without credentials or a cached answer", async () => {
    const fetchFn = respond(200, job);
    await status(fetchFn);

    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe(`${ORIGIN}/jobs/${ID}`);
    expect(init).toMatchObject({ credentials: "omit", cache: "no-store" });
  });

  it("returns the job's status", async () => {
    await expect(status(respond(200, job))).resolves.toEqual({
      kind: "ok",
      job,
    });
  });

  it("says not_found only when the API says so", async () => {
    await expect(
      status(respond(404, { error: "not_found" })),
    ).resolves.toEqual({ kind: "not_found" });
    await expect(
      status(respond(404, "<html>Not Found</html>")),
    ).resolves.toEqual({ kind: "error" });
    await expect(
      status(respond(404, { message: "Not Found" })),
    ).resolves.toEqual({ kind: "error" });
  });

  it.each([
    ["a server error", 500, { error: "internal" }],
    ["another job's status", 200, { ...job,
      id: "11111111-1111-4111-8111-111111111111" }],
    ["a status the contract doesn't have", 200, { ...job, status: "lost" }],
    ["a body that isn't JSON", 200, "<html>"],
  ])("calls %s an error", async (_, code, body) => {
    await expect(status(respond(code, body))).resolves.toEqual({
      kind: "error",
    });
  });

  it("calls a network failure an error, and never throws", async () => {
    const fetchFn = vi.fn<typeof fetch>()
      .mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(status(fetchFn)).resolves.toEqual({ kind: "error" });
  });

  it("calls a request that never answers an error, not aborted",
    async () => {
      const hang = vi.fn<typeof fetch>(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(new DOMException("timed out", "TimeoutError")));
          }),
      );
      const caller = new AbortController();

      await expect(
        fetchJobStatus(ORIGIN, ID, caller.signal, hang, 20),
      ).resolves.toEqual({ kind: "error" });
      expect(caller.signal.aborted).toBe(false);
    });

  it("says aborted when the caller aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchFn = vi.fn<typeof fetch>()
      .mockRejectedValue(new DOMException("aborted", "AbortError"));

    await expect(status(fetchFn, controller.signal)).resolves.toEqual({
      kind: "aborted",
    });
  });
});

const withoutAbortSignalAny = async (check: () => Promise<void>) => {
  const real = Object.getOwnPropertyDescriptor(AbortSignal, "any");
  Object.defineProperty(AbortSignal, "any", {
    value: undefined,
    configurable: true,
  });
  try {
    await check();
  } finally {
    if (real) Object.defineProperty(AbortSignal, "any", real);
  }
};

describe("withTimeout", () => {
  it("fires when the time is up, without touching the caller's signal",
    async () => {
      const caller = new AbortController();
      const signal = withTimeout(caller.signal, 20);

      await new Promise((resolve) =>
        signal.addEventListener("abort", resolve));
      expect(signal.aborted).toBe(true);
      expect(caller.signal.aborted).toBe(false);
    });

  it("fires when the caller aborts", () => {
    const caller = new AbortController();
    const signal = withTimeout(caller.signal, 60_000);
    caller.abort();

    expect(signal.aborted).toBe(true);
  });

  it("falls back to the caller's signal without AbortSignal.any", () =>
    withoutAbortSignalAny(async () => {
      const caller = new AbortController();

      expect(withTimeout(caller.signal, 20)).toBe(caller.signal);
      const job = { id: ID, status: "done", error: null, expiresAt: 9 };
      await expect(status(respond(200, job), caller.signal)).resolves
        .toEqual({ kind: "ok", job });
    }));
});

describe("videoUrl", () => {
  it("plays from the video route, or downloads with ?download=1", () => {
    expect(videoUrl(ORIGIN, ID)).toBe(`${ORIGIN}/jobs/${ID}/video`);
    expect(videoUrl(ORIGIN, ID, { download: true })).toBe(
      `${ORIGIN}/jobs/${ID}/video?download=1`,
    );
  });
});
