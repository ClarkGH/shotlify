/* TODO(Clark): placeholder copy for slice 5e. Every word the render flow
 * shows or announces lives in this file, so it's one place to rewrite in
 * your voice before committing. Rules it already follows: no limits or
 * numbers (public files), error copy stays generic (decided 2026-11-28),
 * "Create", not "Make" (slice 3 copy, item 7). */
import { type RenderState } from "./client";

export const RENDER_COPY = {
  /* Create's blocked reason when no render API is set. This is your paused
   * copy (slice 8, verbatim), reused here: confirm it fits, or replace. */
  renderingOff: "Uh-oh, looks like the service is currently turned off",
  /* Create's blocked reason while a slideshow is on its way. */
  busy: "Your slideshow is on its way",
  uploadProgress: "Upload progress",
  retry: "Try again later",
  resultHeading: "Your slideshow",
  download: "Download slideshow",
  edit: "Edit frames",
} as const;

/* The status line. See `announcement` for what's spoken. */
export type RenderMessage = { title: string; detail: string };

const STILL_HERE = "Your frames are still here.";

/* What the bar says for each state. null = nothing to report (idle), so
 * the bar shows the privacy line instead. */
export const renderMessage = (state: RenderState): RenderMessage | null => {
  switch (state.kind) {
    case "idle":
      return null;
    case "uploading":
      return {
        title: "Uploading frames",
        detail: "Keep this tab open until the upload finishes.",
      };
    case "queued":
      return {
        title: "Waiting to start",
        detail: "It's safe to reload this page.",
      };
    case "rendering":
      return {
        title: "Making your slideshow",
        detail: "It's safe to reload this page.",
      };
    case "done":
      return {
        title: "Your slideshow is ready",
        detail: "Download it to keep it.",
      };
    case "failed":
      return {
        title: "The slideshow didn't finish",
        detail: `${STILL_HERE} Try creating it again.`,
      };
    case "lost":
      return {
        title: "That slideshow is gone",
        detail: `${STILL_HERE} Try creating it again.`,
      };
    case "unreachable":
      return {
        title: "Can't reach the slideshow service",
        detail: "Your slideshow may still be on its way. Try again.",
      };
    case "rejected":
      if (state.error === "queue_full") {
        return {
          title: "Lots of slideshows in line",
          detail: state.retrying
            ? `Trying again shortly. ${STILL_HERE}`
            : `${STILL_HERE} Try again in a little while.`,
        };
      }
      return {
        title: "Something went wrong",
        detail: `${STILL_HERE} Try creating it again.`,
      };
  }
};

/* States where the render stopped and the user decides what's next. */
const STOPPED: ReadonlySet<RenderState["kind"]> = new Set([
  "failed",
  "lost",
  "unreachable",
  "rejected",
]);

/* What the page's live region says for a state, or null for nothing.
 * While things move along, the title is enough ("Uploading frames").
 * When the render stopped, the detail is the part that says what to do,
 * and it can change under the same title (queue_full: "trying again
 * shortly" → "try again in a little while"), so it's spoken too. */
export const announcement = (state: RenderState): string | null => {
  const message = renderMessage(state);
  if (!message) return null;
  return STOPPED.has(state.kind)
    ? `${message.title}. ${message.detail}`
    : message.title;
};
