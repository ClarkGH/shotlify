import { useId, useRef, type JSX } from "react";

import {
  SECONDS_PER_FRAME,
  SecondsPerFrame,
  type Settings,
  Transition,
} from "../render/contract";
import { PICKER_CLASSES } from "./pickerStyles";
import {
  lengthHint,
  playLabel,
  secondsOption,
  SETTINGS_COPY,
  TRANSITION_COPY,
} from "./settingsCopy";

/* The band between the frame strip and Create: time per photo and the
 * transition, with a preview of the transition. The preview is a real
 * ffmpeg render (pnpm previews), hidden from screen readers: the
 * description under the dropdown is its text alternative. Nothing moves
 * until Play (WCAG 2.2.2). */
export type SlideshowSettingsProps = {
  settings: Settings;
  frameCount: number;
  onChange: (settings: Partial<Settings>) => void;
};

export const previewSrc = (transition: Transition): string =>
  `/transitions/${transition}.mp4`;
export const previewStill = (transition: Transition): string =>
  `/transitions/${transition}.jpg`;

const LABEL = "font-bold text-[#1e2422]";

/* A solid ink circle keeps its contrast on any frame; the transparent
 * border becomes a visible one in forced colors, where backgrounds go.
 * Focus: a white ring inside an ink ring, seen on light and dark frames. */
const PLAY =
  `absolute bottom-2 left-2 grid size-11 cursor-pointer place-items-center
  rounded-full border-2 border-solid border-transparent bg-[#1e2422] pl-[3px]
  text-white hover:bg-black focus-visible:outline-[3px]
  focus-visible:outline-solid focus-visible:outline-white
  focus-visible:outline-offset-0 focus-visible:shadow-[0_0_0_6px_#1e2422]`;

const SlideshowSettings = ({
  settings,
  frameCount,
  onChange,
}: SlideshowSettingsProps): JSX.Element => {
  const headingId = useId();
  const timeId = useId();
  const timeHintId = useId();
  const transitionId = useId();
  const transitionHintId = useId();
  const videoRef = useRef<HTMLVideoElement>(null);
  const { secondsPerFrame, transition } = settings;

  // Play is never disabled or hidden while playing: focus stays on it,
  // and pressing it again restarts the clip.
  const play = () => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    // A preview that can't load just doesn't play; the description says
    // what the transition does.
    video.play()?.catch(() => undefined);
  };

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 border-t border-[#c9d1ce] pt-4"
    >
      <h2 id={headingId} className="m-0 text-xl font-bold text-[#1e2422]">
        {SETTINGS_COPY.heading}
      </h2>
      <div
        className={
          `grid items-start gap-x-8 gap-y-4 min-[560px]:grid-cols-2
          min-[900px]:grid-cols-[200px_280px_minmax(0,1fr)]`
        }
      >
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={timeId} className={LABEL}>
            {SETTINGS_COPY.timeLabel}
          </label>
          <select
            id={timeId}
            aria-describedby={timeHintId}
            value={secondsPerFrame}
            onChange={(event) => {
              const parsed = SecondsPerFrame.safeParse(
                Number(event.currentTarget.value));
              if (parsed.success) onChange({ secondsPerFrame: parsed.data });
            }}
            className={PICKER_CLASSES.select}
          >
            {SECONDS_PER_FRAME.map((seconds) => (
              <option key={seconds} value={seconds}>
                {secondsOption(seconds)}
              </option>
            ))}
          </select>
          <p id={timeHintId} className={PICKER_CLASSES.hint}>
            {lengthHint(frameCount, secondsPerFrame)}
          </p>
        </div>

        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={transitionId} className={LABEL}>
            {SETTINGS_COPY.transitionLabel}
          </label>
          <select
            id={transitionId}
            aria-describedby={transitionHintId}
            value={transition}
            onChange={(event) => {
              const parsed = Transition.safeParse(event.currentTarget.value);
              if (parsed.success) onChange({ transition: parsed.data });
            }}
            className={PICKER_CLASSES.select}
          >
            {Transition.options.map((option) => (
              <option key={option} value={option}>
                {TRANSITION_COPY[option].name}
              </option>
            ))}
          </select>
          <p id={transitionHintId} className={PICKER_CLASSES.hint}>
            {TRANSITION_COPY[transition].description}
          </p>
        </div>

        <div
          className={
            `relative w-60 max-w-full min-[560px]:col-span-2
            min-[900px]:col-span-1`
          }
        >
          {/* key: a new transition gets a fresh player, so the old clip
           * stops and its still is swapped. */}
          <video
            key={transition}
            ref={videoRef}
            muted
            playsInline
            preload="none"
            aria-hidden="true"
            poster={previewStill(transition)}
            src={previewSrc(transition)}
            onEnded={(event) => event.currentTarget.load()}
            className="block aspect-video w-full rounded-md bg-[#1c1916]"
          />
          <button
            type="button"
            aria-label={playLabel(transition)}
            onClick={play}
            className={PLAY}
          >
            <svg
              viewBox="0 0 10 10"
              aria-hidden="true"
              focusable="false"
              className="size-4 fill-current"
            >
              <path d="M1 0l9 5-9 5z" />
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
};

export default SlideshowSettings;
