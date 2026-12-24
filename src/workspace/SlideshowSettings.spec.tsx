// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DEFAULT_SETTINGS,
  SECONDS_PER_FRAME,
  type Settings,
  Transition,
} from "../render/contract";
import { lengthHint, TRANSITION_COPY } from "./settingsCopy";
import SlideshowSettings, {
  previewSrc,
  previewStill,
} from "./SlideshowSettings";

const Harness = ({
  frameCount = 6,
  onChange,
}: {
  frameCount?: number;
  onChange?: (settings: Partial<Settings>) => void;
}) => {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  return (
    <SlideshowSettings
      settings={settings}
      frameCount={frameCount}
      onChange={(change) => {
        onChange?.(change);
        setSettings((s) => ({ ...s, ...change }));
      }}
    />
  );
};

const time = () =>
  screen.getByRole<HTMLSelectElement>("combobox", { name: "Time per photo" });
const transition = () =>
  screen.getByRole<HTMLSelectElement>("combobox", { name: "Transition" });
const video = () => document.querySelector("video");
const describedBy = (element: HTMLElement) =>
  document.getElementById(element.getAttribute("aria-describedby") ?? "")
    ?.textContent;

describe("SlideshowSettings", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("is a region named by its heading", () => {
    render(<Harness />);

    expect(screen.getByRole("region", { name: "Timing and transitions" }))
      .toBeTruthy();
    expect(screen.getByRole("heading", { level: 2,
      name: "Timing and transitions" })).toBeTruthy();
  });

  it("offers the API's times and transitions, on the defaults", () => {
    render(<Harness />);

    expect([...time().options].map((o) => Number(o.value)))
      .toEqual([...SECONDS_PER_FRAME]);
    expect([...transition().options].map((o) => o.value))
      .toEqual(Transition.options);
    expect(Number(time().value)).toBe(DEFAULT_SETTINGS.secondsPerFrame);
    expect(transition().value).toBe(DEFAULT_SETTINGS.transition);
  });

  it("says how long the slideshow runs, and updates it", () => {
    render(<Harness frameCount={6} />);

    expect(describedBy(time())).toBe(lengthHint(6, 5));
    fireEvent.change(time(), { target: { value: "10" } });
    expect(describedBy(time())).toBe("6 photos make a 1-minute slideshow.");
  });

  it("describes the transition under its dropdown", () => {
    render(<Harness />);
    fireEvent.change(transition(), { target: { value: "circleopen" } });

    expect(describedBy(transition()))
      .toBe(TRANSITION_COPY.circleopen.description);
  });

  it("reports each change as one setting", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    fireEvent.change(time(), { target: { value: "3" } });
    fireEvent.change(transition(), { target: { value: "pixelize" } });

    expect(onChange.mock.calls).toEqual([
      [{ secondsPerFrame: 3 }],
      [{ transition: "pixelize" }],
    ]);
  });

  it("previews the picked transition, hidden from screen readers", () => {
    render(<Harness />);
    fireEvent.change(transition(), { target: { value: "dissolve" } });

    expect(video()?.getAttribute("src")).toBe(previewSrc("dissolve"));
    expect(video()?.getAttribute("poster")).toBe(previewStill("dissolve"));
    expect(video()?.getAttribute("aria-hidden")).toBe("true");
    expect(video()?.hasAttribute("controls")).toBe(false);
    expect(video()?.autoplay).toBe(false);
    expect(video()?.muted).toBe(true);
  });

  it("names Play after the transition it plays", () => {
    render(<Harness />);

    expect(screen.getByRole("button", { name: "Play preview of Crossfade" }))
      .toBeTruthy();
    fireEvent.change(transition(), { target: { value: "circleopen" } });
    expect(screen.getByRole("button", { name: "Play preview of Circle" }))
      .toBeTruthy();
  });

  it("plays from the start, and keeps focus on Play", () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play")
      .mockResolvedValue(undefined);
    render(<Harness />);
    const button = screen.getByRole("button", { name: /^Play preview/ });
    button.focus();

    fireEvent.click(button);

    expect(play).toHaveBeenCalledTimes(1);
    expect(video()?.currentTime).toBe(0);
    expect(document.activeElement).toBe(button);
  });

  it("survives a preview that can't play", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "play")
      .mockRejectedValue(new Error("NotSupportedError"));
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: /^Play preview/ }));
    await Promise.resolve();

    expect(screen.getByRole("button", { name: /^Play preview/ }))
      .toBeTruthy();
  });

  it("keeps Play focused when the transition changes", () => {
    render(<Harness />);
    const button = screen.getByRole("button", { name: /^Play preview/ });
    button.focus();

    fireEvent.change(transition(), { target: { value: "slideleft" } });

    expect(document.activeElement).toBe(button);
  });
});
