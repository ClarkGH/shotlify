/* Talks to the render API: upload the frames, ask how a job is doing, and
 * build its video's address. Every answer is checked against the copied
 * contract; anything else is a bad response and is never trusted. No
 * cookies or credentials are ever sent. */
import {
  type ErrorCode,
  ErrorResponse,
  frameField,
  JobCreated,
  JobStatusResponse,
} from "./contract";

/* Why an upload made no job: the API's own code, or what went wrong on
 * this side of the wire. */
export type UploadError = ErrorCode | "network" | "bad_response";

export type SubmitResult =
  | { ok: true; id: string }
  | {
      ok: false;
      /* "aborted" only when the caller called abort() */
      error: UploadError | "aborted";
      /* the frame at fault, 0-based, when the API names one */
      index?: number;
      /* only with queue_full: wait this long before trying again */
      retryAfterSeconds?: number;
    };

/* How long a request may take before it counts as a network error. A
 * request that never answers (a server waking up, a dropped connection)
 * would otherwise leave the client waiting forever. The upload's is long:
 * it carries every frame. */
export const UPLOAD_TIMEOUT_MS = 3 * 60_000;
export const STATUS_TIMEOUT_MS = 10_000;

/* The parts of XMLHttpRequest the upload uses, so specs can pass a fake.
 * XHR, not fetch: fetch can't report upload progress in most browsers. */
export type XhrLike = {
  open(method: string, url: string): void;
  send(body: FormData): void;
  abort(): void;
  readonly status: number;
  readonly responseText: string;
  getResponseHeader(name: string): string | null;
  withCredentials: boolean;
  /* ms; 0 (the browser's default) waits forever */
  timeout: number;
  onload: ((event: ProgressEvent<XMLHttpRequestEventTarget>) => void) | null;
  onerror: ((event: ProgressEvent<XMLHttpRequestEventTarget>) => void) | null;
  ontimeout:
    | ((event: ProgressEvent<XMLHttpRequestEventTarget>) => void)
    | null;
  onabort: ((event: ProgressEvent<XMLHttpRequestEventTarget>) => void) | null;
  readonly upload: {
    onprogress:
      | ((event: ProgressEvent<XMLHttpRequestEventTarget>) => void)
      | null;
  };
};

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/* Retry-After as whole seconds. The API only sends seconds; the date form
 * the header also allows is ignored rather than guessed at. */
export const parseRetryAfter = (header: string | null): number | undefined =>
  header !== null && /^\d+$/.test(header.trim())
    ? Number(header.trim())
    : undefined;

/* What an upload's answer means. Pure, so every status is easy to test. */
export const readSubmitAnswer = (
  status: number,
  text: string,
  retryAfter: string | null,
): SubmitResult => {
  const body = parseJson(text);

  if (status === 202) {
    const created = JobCreated.safeParse(body);
    return created.success
      ? { ok: true, id: created.data.id }
      : { ok: false, error: "bad_response" };
  }

  const refused = ErrorResponse.safeParse(body);
  if (!refused.success) return { ok: false, error: "bad_response" };

  const result: SubmitResult = { ok: false, error: refused.data.error };
  if (refused.data.index !== undefined) result.index = refused.data.index;
  if (refused.data.error === "queue_full") {
    const seconds = parseRetryAfter(retryAfter);
    if (seconds !== undefined) result.retryAfterSeconds = seconds;
  }
  return result;
};

/* The upload's progress: 0 to 1, or null when the browser can't tell. */
const progressOf = (
  event: ProgressEvent<XMLHttpRequestEventTarget>,
): number | null =>
  event.lengthComputable && event.total > 0
    ? Math.min(1, event.loaded / event.total)
    : null;

/* Uploads the frames, in order, as one multipart POST /jobs. Never
 * retries: POST isn't idempotent, so a blind retry could make two jobs. */
export const submitJob = (
  origin: string,
  frames: readonly Blob[],
  onProgress: (progress: number | null) => void,
  makeXhr: () => XhrLike = () => new XMLHttpRequest(),
): { result: Promise<SubmitResult>; abort: () => void } => {
  const xhr = makeXhr();

  const result = new Promise<SubmitResult>((resolve) => {
    xhr.upload.onprogress = (event) => onProgress(progressOf(event));
    xhr.onload = () =>
      resolve(
        readSubmitAnswer(
          xhr.status,
          xhr.responseText,
          xhr.getResponseHeader("Retry-After"),
        ),
      );
    xhr.onerror = () => resolve({ ok: false, error: "network" });
    xhr.ontimeout = () => resolve({ ok: false, error: "network" });
    xhr.onabort = () => resolve({ ok: false, error: "aborted" });
  });

  const body = new FormData();
  frames.forEach((frame, index) => {
    // Every frame is a JPEG we encoded; the API judges the bytes anyway.
    body.append(frameField(index), frame, `${frameField(index)}.jpg`);
  });

  xhr.open("POST", `${origin}/jobs`);
  xhr.withCredentials = false;
  xhr.timeout = UPLOAD_TIMEOUT_MS;
  xhr.send(body);

  return { result, abort: () => xhr.abort() };
};

export type StatusResult =
  | { kind: "ok"; job: JobStatusResponse }
  /* the API says there's no such job: restarted, expired or never was */
  | { kind: "not_found" }
  /* no answer, or one that breaks the contract: worth asking again */
  | { kind: "error" }
  | { kind: "aborted" };

/* The caller's signal, plus a timeout where the browser can combine the
 * two. Browsers without AbortSignal.any (before Safari 17.4, Chrome 116,
 * Firefox 124) would throw on every check, so they get the caller's
 * signal alone: no timeout, but every check still works. */
export const withTimeout = (
  signal: AbortSignal,
  timeoutMs: number,
): AbortSignal =>
  typeof AbortSignal.any === "function" &&
  typeof AbortSignal.timeout === "function"
    ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
    : signal;

/* GET /jobs/:id. Never throws. `id` must already be a valid job id (from
 * the API's answer or loadJobId), so it's safe in the path as it is. */
export const fetchJobStatus = async (
  origin: string,
  id: string,
  signal: AbortSignal,
  fetchFn: typeof fetch = fetch,
  timeoutMs: number = STATUS_TIMEOUT_MS,
): Promise<StatusResult> => {
  /* Only the caller's signal means "aborted". The timeout is a request
   * that never answered: an error, so the client backs off and asks
   * again. */
  const failed = (): StatusResult =>
    signal.aborted ? { kind: "aborted" } : { kind: "error" };

  let response: Response;
  let body: unknown;
  try {
    response = await fetchFn(`${origin}/jobs/${id}`, {
      credentials: "omit",
      cache: "no-store",
      // Covers reading the body too, not just the headers.
      signal: withTimeout(signal, timeoutMs),
    });
    body = await response.json();
  } catch {
    return failed();
  }

  if (response.status === 404) {
    // Only the API's own not_found means the job is gone. Any other 404
    // (a proxy's page, a wrong address) is trouble on the way there.
    const refused = ErrorResponse.safeParse(body);
    return refused.success && refused.data.error === "not_found"
      ? { kind: "not_found" }
      : { kind: "error" };
  }

  const parsed = JobStatusResponse.safeParse(body);
  return response.status === 200 && parsed.success && parsed.data.id === id
    ? { kind: "ok", job: parsed.data }
    : { kind: "error" };
};

/* Where the finished video plays from, or downloads from (which tells the
 * API the job can be deleted once the download completes). */
export const videoUrl = (
  origin: string,
  id: string,
  { download = false }: { download?: boolean } = {},
): string => `${origin}/jobs/${id}/video${download ? "?download=1" : ""}`;
