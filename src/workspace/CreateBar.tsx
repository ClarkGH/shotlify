import { type JSX, type RefObject } from "react";

import Button from "../common/components/Button";
import { type RenderState } from "../render/client";
import { RENDER_COPY, renderMessage } from "../render/copy";
import { percent } from "../render/useRender";

/* Not a live region: the page announces each stage once, and the percent
 * lives on the <progress> only (WCAG review P6). One button, blocked but
 * never removed, so focus stays on it. Static, not fixed: a fixed bar can
 * cover the focused control (WCAG 2.4.11). */
export type CreateBarProps = {
  frameCount: number;
  render: RenderState;
  available: boolean;
  onCreate: () => void;
  onRetry: () => void;
  sectionRef?: RefObject<HTMLElement | null>;
};

const ON_ITS_WAY: ReadonlySet<RenderState["kind"]> = new Set([
  "uploading",
  "queued",
  "rendering",
]);

/* Missing frames before "off": it's the reason the user can fix. */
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
