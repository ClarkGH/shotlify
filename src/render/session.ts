/* The current job's id in sessionStorage, so a reload mid-render picks the
 * job back up. Gone when the tab closes. Storage can be switched off or
 * full, and resuming is a nicety, so a storage failure is never an error
 * for the user: it just means no resume. */
import { JobId } from "./contract";

export const JOB_KEY = "shotlify.renderJob";

export type JobStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/* The tab's sessionStorage, or null when the browser won't give it (some
 * privacy settings throw just for reading window.sessionStorage). */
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
    // Full or switched off: this job just won't survive a reload.
  }
};

export const clearJobId = (storage: JobStorage | null): void => {
  try {
    storage?.removeItem(JOB_KEY);
  } catch {
    // Nothing to clear if storage can't be reached.
  }
};

/* The saved id, or null. Anything that isn't a job id is removed, never
 * sent: it ends up in a request path. */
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
