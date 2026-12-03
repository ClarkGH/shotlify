/* Resuming after a reload is a nicety, so a storage failure just means no
 * resume, never an error. */
import { JobId } from "./contract";

export const JOB_KEY = "shotlify.renderJob";

export type JobStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/* Some privacy settings throw just for reading window.sessionStorage. */
export const browserStorage = (): JobStorage | null => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

export const saveJobId = (storage: JobStorage | null, id: string): void => {
  try {
    storage?.setItem(JOB_KEY, id);
  } catch {
    // Full or switched off.
  }
};

export const clearJobId = (storage: JobStorage | null): void => {
  try {
    storage?.removeItem(JOB_KEY);
  } catch {
    // Switched off.
  }
};

/* Anything that isn't a job id is removed, never sent: it ends up in a
 * request path. */
export const loadJobId = (storage: JobStorage | null): string | null => {
  try {
    const raw = storage?.getItem(JOB_KEY) ?? null;
    if (raw === null) return null;
    if (JobId.safeParse(raw).success) return raw;
    storage?.removeItem(JOB_KEY);
    return null;
  } catch {
    return null;
  }
};
