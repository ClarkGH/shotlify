// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { AnnounceProvider, REANNOUNCE_DELAY_MS } from "./announce";
import MusicPicker, { MUSIC_TYPES } from "./MusicPicker";
import { type Song } from "./types";

const makeSongs = (...names: string[]): Song[] =>
  names.map((name) => ({
    id: name, file: new Blob([name]), src: `blob:${name}`, name,
  }));

/* Owns songs and the pick like the page does: removing the picked song
 * means no music (state.ts). */
const Harness = ({
  initial,
  selected = null,
  onAdd = () => undefined,
  onSelect,
}: {
  initial: Song[];
  selected?: string | null;
  onAdd?: (files: File[]) => void;
  onSelect?: (id: string | null) => void;
}) => {
  const [songs, setSongs] = useState(initial);
  const [selectedId, setSelectedId] = useState(selected);
  return (
    <AnnounceProvider>
      <MusicPicker
        songs={songs}
        selectedId={selectedId}
        onSelect={(id) => {
          setSelectedId(id);
          onSelect?.(id);
        }}
        onAdd={onAdd}
        onRemove={(id) => {
          if (id === selectedId) setSelectedId(null);
          setSongs((s) => s.filter((x) => x.id !== id));
        }}
      />
    </AnnounceProvider>
  );
};

const select = () =>
  screen.getByRole<HTMLSelectElement>("combobox", { name: "Music" });
const player = () => document.querySelector("audio");

describe("MusicPicker", () => {
  it("is a region named by its heading, with the hint on the select",
    () => {
      render(<Harness initial={[]} />);

      expect(screen.getByRole("region", { name: "Music" })).toBeTruthy();
      expect(screen.getByRole("heading", { level: 2, name: "Music" }))
        .toBeTruthy();
      expect(select().getAttribute("aria-describedby")).toBeTruthy();
      expect(screen.getByText(/Loops if it's short/).id)
        .toBe(select().getAttribute("aria-describedby"));
    });

  it("starts on No music, with no player and no Remove", () => {
    render(<Harness initial={makeSongs("lullaby.ogg")} />);

    expect([...select().options].map((o) => o.text))
      .toEqual(["No music", "lullaby.ogg"]);
    expect(select().value).toBe("");
    expect(player()).toBeNull();
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
  });

  it("previews the picked song with a named player that doesn't autoplay",
    () => {
      render(
        <Harness initial={makeSongs("lullaby.ogg")} selected="lullaby.ogg" />,
      );

      expect(player()?.getAttribute("src")).toBe("blob:lullaby.ogg");
      expect(player()?.getAttribute("aria-label"))
        .toBe("Preview lullaby.ogg");
      expect(player()?.hasAttribute("controls")).toBe(true);
      expect(player()?.autoplay).toBe(false);
    });

  it("reports a pick, and No music as null", () => {
    const onSelect = vi.fn();
    render(<Harness initial={makeSongs("a.mp3")} onSelect={onSelect} />);

    fireEvent.change(select(), { target: { value: "a.mp3" } });
    fireEvent.change(select(), { target: { value: "" } });

    expect(onSelect.mock.calls).toEqual([["a.mp3"], [null]]);
  });

  it("passes chosen songs up, filtered to MP3 and Ogg", () => {
    const onAdd = vi.fn();
    render(<Harness initial={[]} onAdd={onAdd} />);

    const input = screen.getByLabelText<HTMLInputElement>("Add music");
    expect(input.accept).toBe(MUSIC_TYPES);
    expect(input.multiple).toBe(true);

    const song = new File(["x"], "a.ogg", { type: "audio/ogg" });
    Object.defineProperty(input, "files", { value: [song],
      configurable: true });
    fireEvent.change(input);

    expect(onAdd).toHaveBeenCalledWith([song]);
  });

  it("removes the picked song, says so, and puts focus on the select",
    () => {
      vi.useFakeTimers();
      try {
        render(
          <Harness initial={makeSongs("a.mp3", "b.ogg")} selected="b.ogg" />,
        );
        // Focused before the re-render, it would still show b.ogg.
        const shownOnFocus: string[] = [];
        select().addEventListener("focus", () => {
          shownOnFocus.push(select().value);
        });

        fireEvent.click(
          screen.getByRole("button", { name: "Remove song b.ogg" }));
        expect(shownOnFocus).toEqual([""]);
        act(() => {
          vi.advanceTimersByTime(REANNOUNCE_DELAY_MS);
        });

        expect([...select().options].map((o) => o.text))
          .toEqual(["No music", "a.mp3"]);
        expect(select().value).toBe("");
        expect(document.activeElement).toBe(select());
        expect(screen.getByRole("status").textContent)
          .toBe("Song removed. No music.");
      } finally {
        vi.useRealTimers();
      }
    });
});
