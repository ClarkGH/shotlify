import { type Transition } from "../render/contract";

/* Every word the Timing and transitions band shows. Placeholder copy
 * (Claude's, 2026-12-24): Clark's to rewrite, like copy.ts. */
export const SETTINGS_COPY = {
  heading: "Timing and transitions",
  timeLabel: "Time per photo",
  transitionLabel: "Transition",
  noPhotos: "Add photos to see how long it runs.",
} as const;

/* Keyed by the contract's list, so a new transition can't ship without
 * a name and the description that stands in for its preview. */
export const TRANSITION_COPY: Record<
  Transition,
  { name: string; description: string }
> = {
  fade: { name: "Crossfade", description: "Each photo fades into the next." },
  fadeblack: {
    name: "Fade through black",
    description: "Dips to black between photos.",
  },
  fadewhite: {
    name: "Fade through white",
    description: "Brightens to white between photos.",
  },
  wipeleft: {
    name: "Wipe",
    description: "The next photo wipes across from the right.",
  },
  slideleft: {
    name: "Slide",
    description: "The next photo pushes this one off to the left.",
  },
  circleopen: {
    name: "Circle",
    description: "The next photo opens out from the center.",
  },
  dissolve: {
    name: "Dissolve",
    description: "The next photo appears speck by speck.",
  },
  pixelize: {
    name: "Pixelate",
    description: "Breaks into blocks, then sharpens into the next photo.",
  },
};

export const secondsOption = (seconds: number): string => `${seconds} seconds`;

export const playLabel = (transition: Transition): string =>
  `Play preview of ${TRANSITION_COPY[transition].name}`;

/* "30-second", "1-minute", "1:30". */
const lengthOf = (seconds: number): string => {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return `${rest}-second`;
  return rest === 0
    ? `${minutes}-minute`
    : `${minutes}:${String(rest).padStart(2, "0")}`;
};

/* The hint under Time per photo: "6 photos make a 30-second slideshow."
 * The API makes frames × seconds, crossfades included. */
export const lengthHint = (
  frameCount: number,
  secondsPerFrame: number,
): string => {
  if (!(frameCount >= 1)) return SETTINGS_COPY.noPhotos;
  const photos = frameCount === 1
    ? "1 photo makes"
    : `${frameCount} photos make`;
  return `${photos} a ${lengthOf(frameCount * secondsPerFrame)} slideshow.`;
};
