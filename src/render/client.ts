/* States and recovery are drawn in docs/render-client.md. */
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
  | { kind: "uploading"; progress: number | null }
  | {
      kind: "rejected";
      error: UploadError;
      index?: number;
      retryAfterSeconds?: number;
      retrying: boolean;
    }
  | { kind: "queued"; id: string }
  | { kind: "rendering"; id: string }
  | { kind: "done"; id: string; expiresAt: number | null }
  | { kind: "failed"; id: string; error: FailureCode }
  | { kind: "lost"; id: string }
  | { kind: "unreachable"; id: string };

export type RenderClientOptions = {
  origin: string;
  onChange: (state: RenderState) => void;
  storage: JobStorage | null;
  submit?: typeof submitJob;
  fetchStatus?: typeof fetchJobStatus;
  now?: () => number;
};

export type RenderClient = {
  readonly state: RenderState;
  start: (frames: readonly Blob[], music?: Blob | null) => boolean;
  resume: () => boolean;
  retry: () => boolean;
  reset: () => void;
  /* After a download: the API deletes the job, so a reload shouldn't
   * resume it and call it lost. */
  forget: () => void;
  /* Keeps the saved id, so a reload can still resume. */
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
  // Callbacks from an earlier run are ignored, so a late answer can't
  // overwrite a newer state.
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

  // A full queue is retried once by itself; after that it's the user's call.
  const upload = (
    frames: readonly Blob[],
    music: Blob | null,
    autoRetried: boolean,
  ) => {
    stop();
    const thisRun = run;
    clearJobId(storage);
    set({ kind: "uploading", progress: 0 });

    const sending = submit(origin, { frames, music }, (progress) => {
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
          timer = setTimeout(() => upload(frames, music, true), waitMs);
        }
        return;
      }
      saveJobId(storage, answer.id);
      set({ kind: "queued", id: answer.id });
      schedule(answer.id, thisRun, POLL_MS, null, 0);
    });
  };

  const pollNow = (id: string) => {
    stop();
    set({ kind: "queued", id });
    poll(id, run, null, 0);
  };

  return {
    get state() {
      return state;
    },

    start(frames, music = null) {
      if (disposed || BUSY.has(state.kind) || frames.length === 0) {
        return false;
      }
      upload(frames, music, false);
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
