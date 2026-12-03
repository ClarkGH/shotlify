import { useCallback, useEffect, useRef, useState } from "react";

import {
  createRenderClient,
  type RenderClient,
  type RenderState,
} from "./client";
import { browserStorage } from "./session";

/* Upload progress as a whole percent, or null when unknown. */
export const percent = (progress: number | null): number | null =>
  progress === null ? null : Math.round(progress * 100);

/* Progress events arrive many times a second. A new state that only moves
 * the upload by less than a whole percent isn't worth a re-render. */
export const sameView = (before: RenderState, after: RenderState): boolean =>
  before.kind === "uploading" &&
  after.kind === "uploading" &&
  percent(before.progress) === percent(after.progress);

export type RenderControls = {
  state: RenderState;
  /* false when no render API is set: rendering is off */
  available: boolean;
  create: (frames: readonly Blob[]) => void;
  retry: () => void;
  /* Leaves the finished (or failed) slideshow and goes back to editing. */
  edit: () => void;
  /* The user started the download: the API deletes the job once it
   * completes, so stop remembering it for a reload. */
  downloaded: () => void;
};

/* The render client as React state. One client per origin; it resumes a
 * job saved by an earlier load of the page, and stops when the page
 * unmounts. Created inside the effect, so React's development
 * double-mount disposes the first one instead of leaving two polling. */
export const useRender = (
  origin: string | undefined,
  makeClient: typeof createRenderClient = createRenderClient,
): RenderControls => {
  const [state, setState] = useState<RenderState>({ kind: "idle" });
  const client = useRef<RenderClient | null>(null);

  useEffect(() => {
    if (!origin) return;
    const current = makeClient({
      origin,
      storage: browserStorage(),
      onChange: (next) =>
        setState((before) => (sameView(before, next) ? before : next)),
    });
    client.current = current;
    current.resume();
    return () => {
      current.dispose();
      client.current = null;
    };
  }, [origin, makeClient]);

  const create = useCallback((frames: readonly Blob[]) => {
    client.current?.start(frames);
  }, []);
  const retry = useCallback(() => {
    client.current?.retry();
  }, []);
  const edit = useCallback(() => {
    client.current?.reset();
  }, []);
  const downloaded = useCallback(() => {
    client.current?.forget();
  }, []);

  return {
    state,
    available: Boolean(origin),
    create,
    retry,
    edit,
    downloaded,
  };
};
