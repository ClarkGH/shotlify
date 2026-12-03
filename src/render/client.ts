/* The render client: one state value for the UI, moved along by the
 * upload, then status checks every POLL_MS until the job is done, failed
 * or gone. No React; slice 5e puts it on screen.
 *
 *   idle → uploading → queued ⇄ rendering → done | failed | lost
 *            ↓                      ↓
 *         rejected             unreachable (Retry polls again)
 *
 * A queue_full rejection with a Retry-After the client is willing to wait
 * out is retried once by itself (`retrying: true` while it waits); after
 * that, it's the user's call.
 *
 * The job id is saved once the API accepts the upload, so resume() after a
 * reload keeps polling the same job. It's forgotten when the job fails or
 * is gone, on reset(), and on forget() (after a download). */
import {
  fetchJobStatus,
  submitJob,
  type UploadError,
} from "./api";
import { type FailureCode } from "./contract";
import {
  backoffDelay,
  GIVE_UP_MS,
  MAX_FULL_WAIT_MS,
  POLL_MS,
} from "./poll";
import {
  clearJobId,
  type JobStorage,
  loadJobId,
  saveJobId,
} from "./session";

export type RenderState =
  | { kind: "idle" }
  /* 0 to 1, or null when the browser can't tell */
  | { kind: "uploading"; progress: number | null }
  /* The API refused the upload, so there's no job. */
  | {
      kind: "rejected";
      error: UploadError;
      index?: number;
      retryAfterSeconds?: number;
      /* true while the one automatic queue_full retry is waiting */
      retrying: boolean;
    }
  | { kind: "queued"; id: string }
  | { kind: "rendering"; id: string }
  /* expiresAt: epoch ms when the API deletes the video */
  | { kind: "done"; id: string; expiresAt: number | null }
  | { kind: "failed"; id: string; error: FailureCode }
  /* The API doesn't know the job: restarted, expired, or never was. */
  | { kind: "lost"; id: string }
  /* Status checks failed for GIVE_UP_MS in a row. The job may be fine. */
  | { kind: "unreachable"; id: string };

export type RenderClientOptions = {
  /* The render API's origin, already validated (env schema). */
  origin: string;
  /* Called with every new state. */
  onChange: (state: RenderState) => void;
  storage: JobStorage | null;
  /* Swapped out by specs. */
  submit?: typeof submitJob;
  fetchStatus?: typeof fetchJobStatus;
  now?: () => number;
};

export type RenderClient = {
  readonly state: RenderState;
  /* Uploads the frames. False (and nothing happens) with no frames, while
   * a job is already uploading or in the API's hands, or after dispose. */
  start: (frames: readonly Blob[]) => boolean;
  /* After a reload: polls the saved job, if there is one. Only from
   * idle. */
  resume: () => boolean;
  /* From unreachable: polls the same job again. */
  retry: () => boolean;
  /* Back to idle and forgets the job. An upload in flight is aborted; a
   * job the API already has is left to expire there. */
  reset: () => void;
  /* Forgets the saved job without changing the state. For after a
   * download: the API deletes the job then, so a reload shouldn't try to
   * resume it and report it lost. */
  forget: () => void;
  /* Stops everything without another onChange (the page is going away).
   * Keeps the saved id, so a reload can still resume. */
  dispose: () => void;
};

const BUSY: ReadonlySet<RenderState["kind"]> = new Set([
  "uploading",
  "queued",
  "rendering",
]);

export const createRenderClient = ({
  origin,
  onChange,
  storage,
  submit = submitJob,
  fetchStatus = fetchJobStatus,
  now = Date.now,
}: RenderClientOptions): RenderClient => {
  let state: RenderState = { kind: "idle" };
  let disposed = false;
  /* Bumped by stop(). Every callback carries the run it started in and
   * does nothing if the run has moved on, so a late answer from an
   * aborted request can't overwrite a newer state. */
  let run = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abortUpload: (() => void) | undefined;
  let controller: AbortController | undefined;

  const set = (next: RenderState) => {
    state = next;
    onChange(next);
  };

  const stop = () => {
    run += 1;
    clearTimeout(timer);
    timer = undefined;
    abortUpload?.();
    abortUpload = undefined;
    controller?.abort();
    controller = undefined;
  };

  /* failingSince: when the current run of errors began, or null. */
  const poll = (
    id: string,
    thisRun: number,
    failingSince: number | null,
    failures: number,
  ) => {
    const current = new AbortController();
    controller = current;

    void fetchStatus(origin, id, current.signal).then((result) => {
      if (thisRun !== run) return;
      controller = undefined;

      switch (result.kind) {
        case "aborted":
          return;
        case "not_found":
          clearJobId(storage);
          set({ kind: "lost", id });
          return;
        case "error": {
          const since = failingSince ?? now();
          if (now() - since >= GIVE_UP_MS) {
            set({ kind: "unreachable", id });
            return;
          }
          schedule(id, thisRun, backoffDelay(failures + 1), since,
            failures + 1);
          return;
        }
        case "ok": {
          const { job } = result;
          if (job.status === "done") {
            set({ kind: "done", id, expiresAt: job.expiresAt });
            return;
          }
          if (job.status === "failed") {
            clearJobId(storage);
            set({ kind: "failed", id, error: job.error ?? "render_failed" });
            return;
          }
          if (state.kind !== job.status) set({ kind: job.status, id });
          schedule(id, thisRun, POLL_MS, null, 0);
        }
      }
    });
  };

  const schedule = (
    id: string,
    thisRun: number,
    delay: number,
    failingSince: number | null,
    failures: number,
  ) => {
    timer = setTimeout(
      () => poll(id, thisRun, failingSince, failures),
      delay,
    );
  };

  /* Uploads the frames and starts polling the new job. `autoRetried`: this
   * is already the one automatic retry after queue_full, so another full
   * queue goes to the user. */
  const upload = (frames: readonly Blob[], autoRetried: boolean) => {
    stop();
    const thisRun = run;
    clearJobId(storage);
    set({ kind: "uploading", progress: 0 });

    const sending = submit(origin, frames, (progress) => {
      if (thisRun === run) set({ kind: "uploading", progress });
    });
    abortUpload = sending.abort;

    void sending.result.then((answer) => {
      if (thisRun !== run) return;
      abortUpload = undefined;
      if (!answer.ok) {
        if (answer.error === "aborted") return;
        const { error, index, retryAfterSeconds } = answer;
        const waitMs = retryAfterSeconds === undefined
          ? undefined
          : retryAfterSeconds * 1000;
        const retrying =
          error === "queue_full" &&
          !autoRetried &&
          waitMs !== undefined &&
          waitMs <= MAX_FULL_WAIT_MS;
        set({
          kind: "rejected",
          error,
          retrying,
          ...(index === undefined ? {} : { index }),
          ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }),
        });
        if (retrying) {
          timer = setTimeout(() => upload(frames, true), waitMs);
        }
        return;
      }
      saveJobId(storage, answer.id);
      set({ kind: "queued", id: answer.id });
      schedule(answer.id, thisRun, POLL_MS, null, 0);
    });
  };

  /* Polls `id` right away. The state says queued until the first answer
   * says otherwise. */
  const pollNow = (id: string) => {
    stop();
    set({ kind: "queued", id });
    poll(id, run, null, 0);
  };

  return {
    get state() {
      return state;
    },

    start(frames) {
      if (disposed || BUSY.has(state.kind) || frames.length === 0) {
        return false;
      }
      upload(frames, false);
      return true;
    },

    resume() {
      if (disposed || state.kind !== "idle") return false;
      const id = loadJobId(storage);
      if (id === null) return false;
      pollNow(id);
      return true;
    },

    retry() {
      if (disposed || state.kind !== "unreachable") return false;
      pollNow(state.id);
      return true;
    },

    reset() {
      if (disposed) return;
      stop();
      clearJobId(storage);
      set({ kind: "idle" });
    },

    forget() {
      clearJobId(storage);
    },

    dispose() {
      disposed = true;
      stop();
    },
  };
};
