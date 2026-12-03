/* Every word the render flow shows or speaks. Clark's copy: no numbers,
 * errors stay generic (copy.spec.ts checks both). */
import { type RenderState } from "./client";

export const RENDER_COPY = {
  renderingOff: "Uh-oh, looks like the service is currently turned off",
  busy: "Your slideshow is on its way",
  uploadProgress: "Upload progress",
  retry: "Try again later",
  resultHeading: "Your slideshow",
  download: "Download slideshow",
  edit: "Edit frames",
} as const;

export type RenderMessage = { title: string; detail: string };

const STILL_HERE = "Your frames are still here.";

/* null while idle: the bar shows the privacy line. */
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

const STOPPED: ReadonlySet<RenderState["kind"]> = new Set([
  "failed",
  "lost",
  "unreachable",
  "rejected",
]);

/* Once stopped, the detail says what to do, and it can change under the
 * same title (queue_full), so it's spoken too. */
export const announcement = (state: RenderState): string | null => {
  const message = renderMessage(state);
  if (!message) return null;
  return STOPPED.has(state.kind)
    ? `${message.title}. ${message.detail}`
    : message.title;
};
