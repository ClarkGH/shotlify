import { type RefObject } from "react";

import Button from "../common/components/Button";
import { type RenderState } from "../render/client";
import { RENDER_COPY, renderMessage } from "../render/copy";
import { percent } from "../render/useRender";

/* The "Create slideshow" bar: the status line, the upload's progress bar,
 * and one button. The status line shows the privacy line ("Nothing is
 * stored. Download your slideshow or it's gone.") until a render starts,
 * then what the render is doing (render/copy.ts). It isn't a live region:
 * the page announces each stage once (Workspace), and the percentage
 * lives on the <progress> only, so a screen reader isn't read every tick
 * (WCAG review P6).
 *
 * One button, always: "Create slideshow", or "Try again" when the API
 * can't be reached. It's the same element either way, so focus stays on
 * it as the render moves along. Blocked (never removed) while there are
 * no frames, while a slideshow is on its way, or when rendering is off.
 *
 * Static, not fixed to the viewport: a fixed bar can cover whatever has
 * keyboard focus (WCAG 2.4.11), which is what the prototype ran into. */
export type CreateBarProps = {
  frameCount: number;
  render: RenderState;
  /* false when no render API is set */
  available: boolean;
  onCreate: () => void;
  onRetry: () => void;
  /* For the page to put focus back on the button (after "Edit frames"). */
  sectionRef?: RefObject<HTMLElement>;
};

const ON_ITS_WAY: ReadonlySet<RenderState["kind"]> = new Set([
  "uploading",
  "queued",
  "rendering",
]);

/* Why the button is blocked, or undefined when it isn't. A slideshow on
 * its way comes first (it's what's happening); then missing frames, the
 * one reason the user can fix; then rendering being off (no API set: a
 * setup problem, not the live site's off switch). */
const blockedReason = (
  frameCount: number,
  render: RenderState,
  available: boolean,
): string | undefined => {
  if (render.kind === "unreachable") return undefined;
  if (ON_ITS_WAY.has(render.kind)) return RENDER_COPY.busy;
  // `< 1` rather than `=== 0`: a bad count (negative, NaN) blocks too.
  if (!(frameCount >= 1)) return "No frames collected";
  if (!available) return RENDER_COPY.renderingOff;
  return undefined;
};

const CreateBar = ({
  frameCount,
  render,
  available,
  onCreate,
  onRetry,
  sectionRef,
}: CreateBarProps): JSX.Element => {
  const message = renderMessage(render);
  const retrying = render.kind === "unreachable";
  const progress = render.kind === "uploading" ? percent(render.progress)
    : undefined;

  return (
    <section
      ref={sectionRef}
      aria-label="Create slideshow"
      className="border-t border-[#c9d1ce] bg-[#f1f4f3]"
    >
      <div
        className={
          `mx-auto flex max-w-[1200px] flex-wrap items-center
          justify-between gap-x-6 gap-y-3 px-10 py-[18px]`
        }
      >
        <div className="flex min-w-0 flex-col gap-1.5">
          {message ? (
            <p className="m-0 text-sm text-[#56615e]">
              <strong className="block text-base text-[#1e2422]">
                {message.title}
              </strong>
              {message.detail}
            </p>
          ) : (
            <p className="m-0 text-sm text-[#56615e]">
              Nothing is stored. Download your slideshow or it&apos;s gone.
            </p>
          )}
          {progress !== undefined && (
            // No value = indeterminate, when the browser can't tell.
            <progress
              aria-label={RENDER_COPY.uploadProgress}
              max={100}
              value={progress ?? undefined}
              className="h-2 w-56 max-w-full accent-[#1e2422]"
            />
          )}
        </div>
        <Button
          variant="main"
          disabledReason={blockedReason(frameCount, render, available)}
          onClick={retrying ? onRetry : onCreate}
        >
          {retrying ? RENDER_COPY.retry : "Create slideshow"}
        </Button>
      </div>
    </section>
  );
};

export default CreateBar;
