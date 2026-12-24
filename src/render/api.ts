import {
  type ErrorCode,
  ErrorResponse,
  frameField,
  JobCreated,
  MUSIC_FIELD,
  JobStatusResponse,
  type Settings,
  SETTINGS_FIELD,
} from "./contract";

export type UploadError = ErrorCode | "network" | "bad_response";

export type SubmitResult =
  | { ok: true; id: string }
  | {
      ok: false;
      error: UploadError | "aborted";
      index?: number;
      retryAfterSeconds?: number;
    };

/* Without these, a request that never answers leaves the client waiting
 * forever. */
export const UPLOAD_TIMEOUT_MS = 3 * 60_000;
export const STATUS_TIMEOUT_MS = 10_000;

/* XHR, not fetch: fetch can't report upload progress in most browsers. */
export type XhrLike = {
  open(method: string, url: string): void;
  send(body: FormData): void;
  abort(): void;
  readonly status: number;
  readonly responseText: string;
  getResponseHeader(name: string): string | null;
  withCredentials: boolean;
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

/* Seconds only: the API never sends the date form. */
export const parseRetryAfter = (header: string | null): number | undefined =>
  header !== null && /^\d+$/.test(header.trim())
    ? Number(header.trim())
    : undefined;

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

const progressOf = (
  event: ProgressEvent<XMLHttpRequestEventTarget>,
): number | null =>
  event.lengthComputable && event.total > 0
    ? Math.min(1, event.loaded / event.total)
    : null;

/* What one render sends: the frames in order, a song or none, and how
 * the slideshow plays. */
export type Upload = {
  frames: readonly Blob[];
  music: Blob | null;
  settings: Settings;
};

/* Never retries: POST isn't idempotent, so a retry could make two jobs. */
export const submitJob = (
  origin: string,
  { frames, music, settings }: Upload,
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
    body.append(frameField(index), frame, `${frameField(index)}.jpg`);
  });
  // The API reads the song's type from its bytes; the name is a label.
  if (music) body.append(MUSIC_FIELD, music, MUSIC_FIELD);
  body.append(SETTINGS_FIELD, JSON.stringify(settings));

  xhr.open("POST", `${origin}/jobs`);
  xhr.withCredentials = false;
  xhr.timeout = UPLOAD_TIMEOUT_MS;
  xhr.send(body);

  return { result, abort: () => xhr.abort() };
};

export type StatusResult =
  | { kind: "ok"; job: JobStatusResponse }
  | { kind: "not_found" }
  | { kind: "error" }
  | { kind: "aborted" };

/* Before Safari 17.4, Chrome 116 and Firefox 124 there's no
 * AbortSignal.any: those browsers get no timeout rather than a throw on
 * every check. */
export const withTimeout = (
  signal: AbortSignal,
  timeoutMs: number,
): AbortSignal =>
  typeof AbortSignal.any === "function" &&
  typeof AbortSignal.timeout === "function"
    ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
    : signal;

/* Never throws. `id` must already be a valid job id: it goes in the path
 * as is. */
export const fetchJobStatus = async (
  origin: string,
  id: string,
  signal: AbortSignal,
  fetchFn: typeof fetch = fetch,
  timeoutMs: number = STATUS_TIMEOUT_MS,
): Promise<StatusResult> => {
  // A timeout is an error (back off, ask again); only the caller aborts.
  const failed = (): StatusResult =>
    signal.aborted ? { kind: "aborted" } : { kind: "error" };

  let response: Response;
  let body: unknown;
  try {
    response = await fetchFn(`${origin}/jobs/${id}`, {
      credentials: "omit",
      cache: "no-store",
      signal: withTimeout(signal, timeoutMs),
    });
    body = await response.json();
  } catch {
    return failed();
  }

  if (response.status === 404) {
    // Only the API's own not_found means gone; a proxy's 404 doesn't.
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

export const videoUrl = (
  origin: string,
  id: string,
  { download = false }: { download?: boolean } = {},
): string => `${origin}/jobs/${id}/video${download ? "?download=1" : ""}`;
