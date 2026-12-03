// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { type RenderState } from "../render/client";
import { RENDER_COPY } from "../render/copy";
import CreateBar from "./CreateBar";

const renderBar = (
  frameCount: number,
  state: RenderState = { kind: "idle" },
  available = true,
) => {
  const onCreate = vi.fn();
  const onRetry = vi.fn();
  render(
    <CreateBar
      frameCount={frameCount}
      render={state}
      available={available}
      onCreate={onCreate}
      onRetry={onRetry}
    />,
  );
  const button = screen.getByRole("button");
  return { onCreate, onRetry, button };
};

/* The text a screen reader reads as the button's description. */
const description = (button: HTMLElement) =>
  (button.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ")
    .trim();

describe("CreateBar", () => {
  it("is a region named for its action", () => {
    renderBar(1);

    expect(screen.getByRole("region", { name: "Create slideshow" }))
      .toBeTruthy();
  });

  it("shows the privacy line", () => {
    renderBar(1);

    expect(
      screen.getByText(
        "Nothing is stored. Download your slideshow or it's gone.",
      ),
    ).toBeTruthy();
  });

  it("blocks with a reason when there are no frames", () => {
    const { button, onCreate } = renderBar(0);

    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(description(button)).toBe("No frames collected");

    fireEvent.click(button);
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("keeps the reason out of the reading order (hidden, not sr-only)", () => {
    const { button } = renderBar(0);

    // aria-describedby still reads a hidden element; hidden stops a screen
    // reader browsing the page from also reading it as stray text.
    const id = button.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(id)?.hidden).toBe(true);
  });

  it("stays focusable while blocked, so the reason can be heard", () => {
    const { button } = renderBar(0);

    button.focus();
    expect(document.activeElement).toBe(button);
  });

  it.each([-1, Number.NaN])("blocks on a bad count (%s)", (count) => {
    const { button, onCreate } = renderBar(count);

    fireEvent.click(button);
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("creates when there are frames", () => {
    const { button, onCreate } = renderBar(3);

    expect(button.getAttribute("aria-disabled")).toBeNull();
    expect(description(button)).toBe("");

    fireEvent.click(button);
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it("blocks with the off reason when rendering is off", () => {
    const { button, onCreate } = renderBar(3, { kind: "idle" }, false);

    expect(description(button)).toBe(RENDER_COPY.renderingOff);
    fireEvent.click(button);
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("asks for frames before saying rendering is off", () => {
    const { button } = renderBar(0, { kind: "idle" }, false);

    expect(description(button)).toBe("No frames collected");
  });

  it.each([
    { kind: "uploading", progress: 0.5 },
    { kind: "queued", id: "x" },
    { kind: "rendering", id: "x" },
  ] as RenderState[])("blocks while $kind", (state) => {
    const { button, onCreate } = renderBar(3, state);

    expect(description(button)).toBe(RENDER_COPY.busy);
    fireEvent.click(button);
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("replaces the privacy line with the stage, and shows progress", () => {
    renderBar(3, { kind: "uploading", progress: 0.256 });

    expect(screen.queryByText(/Nothing is stored/)).toBeNull();
    expect(screen.getByText("Uploading frames")).toBeTruthy();
    expect(
      screen.getByRole("progressbar", { name: RENDER_COPY.uploadProgress })
        .getAttribute("value"),
    ).toBe("26");
  });

  it("shows an indeterminate bar when the browser can't tell", () => {
    renderBar(3, { kind: "uploading", progress: null });

    expect(screen.getByRole("progressbar").hasAttribute("value"))
      .toBe(false);
  });

  it("has no progress bar outside the upload", () => {
    renderBar(3, { kind: "rendering", id: "x" });

    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("isn't a live region (the page announces each stage once)", () => {
    renderBar(3, { kind: "rendering", id: "x" });

    expect(document.querySelector("[aria-live]")).toBeNull();
  });

  it("becomes Try again when unreachable, even with no frames", () => {
    const { button, onRetry, onCreate } = renderBar(0,
      { kind: "unreachable", id: "x" });

    expect(button.textContent).toBe(RENDER_COPY.retry);
    expect(button.getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(button);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onCreate).not.toHaveBeenCalled();
  });
});
