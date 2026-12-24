import { useCallback, useEffect, useRef, useState } from "react";

import {
  createRenderClient,
  type RenderClient,
  type RenderState,
} from "./client";
import { browserStorage } from "./session";

export const percent = (progress: number | null): number | null =>
  progress === null ? null : Math.round(progress * 100);

/* Progress events arrive many times a second; skip re-renders that don't
 * change the whole percent. */
export const sameView = (before: RenderState, after: RenderState): boolean =>
  before.kind === "uploading" &&
  after.kind === "uploading" &&
  percent(before.progress) === percent(after.progress);

export type RenderControls = {
  state: RenderState;
  available: boolean;
  create: (frames: readonly Blob[], music?: Blob | null) => void;
  retry: () => void;
  edit: () => void;
  downloaded: () => void;
};

/* The client is made inside the effect, so React's development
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

  const create = useCallback(
    (frames: readonly Blob[], music: Blob | null = null) => {
      client.current?.start(frames, music);
    },
    [],
  );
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
