import { describe, expect, it } from "vitest";

import { Transition } from "../render/contract";
import {
  lengthHint,
  playLabel,
  SETTINGS_COPY,
  TRANSITION_COPY,
} from "./settingsCopy";

describe("lengthHint", () => {
  it.each([
    [6, 5, "6 photos make a 30-second slideshow."],
    [1, 3, "1 photo makes a 3-second slideshow."],
    [12, 5, "12 photos make a 1-minute slideshow."],
    [9, 10, "9 photos make a 1:30 slideshow."],
    [61, 3, "61 photos make a 3:03 slideshow."],
  ])("%i photos at %i seconds: %s", (frames, seconds, text) => {
    expect(lengthHint(frames, seconds)).toBe(text);
  });

  it.each([0, -1, Number.NaN])("asks for photos when there are %s", (n) => {
    expect(lengthHint(n, 5)).toBe(SETTINGS_COPY.noPhotos);
  });
});

describe("TRANSITION_COPY", () => {
  it.each(Transition.options)("names and describes %s", (transition) => {
    expect(TRANSITION_COPY[transition].name).not.toBe("");
    expect(TRANSITION_COPY[transition].description).toMatch(/\.$/);
  });

  it("gives every transition its own name", () => {
    const names = Object.values(TRANSITION_COPY).map(({ name }) => name);

    expect(new Set(names).size).toBe(names.length);
  });
});

describe("playLabel", () => {
  it("names the transition it plays", () => {
    expect(playLabel("circleopen")).toBe("Play preview of Circle");
  });
});
