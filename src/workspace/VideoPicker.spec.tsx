// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AnnounceProvider, REANNOUNCE_DELAY_MS } from "./announce";
import { neighborAfterRemove } from "./model";
import { type Video } from "./types";
import VideoPicker, { VIDEO_TYPES } from "./VideoPicker";

const makeVideos = (...names: string[]): Video[] =>
  names.map((name) => ({
    id: name,
    src: `data:video/mp4;base64,${name}`,
    name,
  }));

/* Owns videos and selection like the page does (state.ts): removing the
 * shown video shows its neighbor. */
const Harness = ({
  initial,
  selected = initial[0]?.id ?? null,
  onAdd = () => undefined,
  onSelect,
}: {
  initial: Video[];
  selected?: string | null;
  onAdd?: (files: File[]) => void;
  onSelect?: (id: string) => void;
}) => {
  const [videos, setVideos] = useState(initial);
  const [selectedId, setSelectedId] = useState(selected);
  return (
    <AnnounceProvider>
      <VideoPicker
        videos={videos}
        selectedId={selectedId}
        onSelect={(id) => {
          setSelectedId(id);
          onSelect?.(id);
        }}
        onAdd={onAdd}
        onRemove={(id) => {
          if (id === selectedId) {
            setSelectedId(neighborAfterRemove(videos, id));
          }
          setVideos((v) => v.filter((x) => x.id !== id));
        }}
      />
    </AnnounceProvider>
  );
};

const select = () =>
  screen.getByRole<HTMLSelectElement>("combobox", { name: "Video" });
const removeButton = (name: string) =>
  screen.getByRole("button", { name: `Remove video ${name}` });

describe("VideoPicker", () => {
  it("is a region named by its heading, which also names the select",
    () => {
      render(<Harness initial={makeVideos("a.mp4")} />);

      expect(screen.getByRole("region", { name: "Video" })).toBeTruthy();
      expect(screen.getByRole("heading", { level: 2, name: "Video" }))
        .toBeTruthy();
      expect(select().value).toBe("a.mp4");
    });

  it("offers every video, showing the selected one", () => {
    render(
      <Harness initial={makeVideos("a.mp4", "b.mp4")} selected="b.mp4" />,
    );

    expect([...select().options].map((o) => o.text))
      .toEqual(["a.mp4", "b.mp4"]);
    expect(select().value).toBe("b.mp4");
  });

  it("reports a pick", () => {
    const onSelect = vi.fn();
    render(
      <Harness initial={makeVideos("a.mp4", "b.mp4")} onSelect={onSelect} />,
    );

    fireEvent.change(select(), { target: { value: "b.mp4" } });

    expect(onSelect).toHaveBeenCalledWith("b.mp4");
    expect(select().value).toBe("b.mp4");
  });

  it("says there are no videos yet, offers Add, and no Remove", () => {
    render(<Harness initial={[]} />);

    expect([...select().options].map((o) => o.text))
      .toEqual(["No videos yet"]);
    expect(screen.getByLabelText("Add video")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
  });

  it("passes chosen videos up", () => {
    const onAdd = vi.fn();
    render(<Harness initial={[]} onAdd={onAdd} />);

    const input = screen.getByLabelText<HTMLInputElement>("Add video");
    expect(input.accept).toBe(VIDEO_TYPES);
    expect(input.multiple).toBe(true);

    const video = new File(["x"], "a.mp4", { type: "video/mp4" });
    Object.defineProperty(input, "files", {
      value: [video],
      configurable: true,
    });
    fireEvent.change(input);

    expect(onAdd).toHaveBeenCalledWith([video]);
  });

  it("removes only the selected video, named on the button", () => {
    render(
      <Harness initial={makeVideos("a.mp4", "b.mp4")} selected="b.mp4" />,
    );

    expect(screen.getAllByRole("button", { name: /^Remove/ })).toHaveLength(1);
    fireEvent.click(removeButton("b.mp4"));

    expect([...select().options].map((o) => o.text)).toEqual(["a.mp4"]);
  });

  it("puts focus back on the select after a remove", () => {
    render(<Harness initial={makeVideos("a.mp4", "b.mp4")} />);

    fireEvent.click(removeButton("a.mp4"));

    expect(document.activeElement).toBe(select());
    expect(select().value).toBe("b.mp4");
  });

  it("focuses the select only once it shows the next video", () => {
    render(<Harness initial={makeVideos("a.mp4", "b.mp4")} />);
    const shownOnFocus: string[] = [];
    select().addEventListener("focus", () => {
      shownOnFocus.push(select().value);
    });

    fireEvent.click(removeButton("a.mp4"));

    expect(shownOnFocus).toEqual(["b.mp4"]);
  });

  it("keeps the select to focus when the only video goes", () => {
    render(<Harness initial={makeVideos("a.mp4")} />);

    fireEvent.click(removeButton("a.mp4"));

    expect(document.activeElement).toBe(select());
  });

  /* The case logic has its own specs (model.spec.ts). */
  describe("announcing a remove", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    const spoken = () => {
      act(() => {
        vi.advanceTimersByTime(REANNOUNCE_DELAY_MS);
      });
      return screen.getByRole("status").textContent;
    };

    it("names the video shown next", () => {
      render(<Harness initial={makeVideos("a.mp4", "b.mp4")} />);

      fireEvent.click(removeButton("a.mp4"));

      expect(spoken()).toBe("Video removed. Now showing b.mp4.");
    });

    it("says none are left when the last video goes", () => {
      render(<Harness initial={makeVideos("a.mp4")} />);

      fireEvent.click(removeButton("a.mp4"));

      expect(spoken()).toBe("Video removed. No videos left.");
    });
  });
});
