import { describe, expect, it } from "vitest";

import { DEFAULT_SETTINGS } from "../render/contract";
import {
  emptyWorkspace,
  workspaceReducer,
  type WorkspaceState,
} from "./state";
import { type Frame, type Song, type Video } from "./types";

const video = (id: string): Video => ({ id, src: `data:${id}`, name: id });
const frame = (id: string): Frame => ({
  id,
  blob: new Blob([id]),
  source: { kind: "photo", fileName: id },
  src: `blob:${id}`,
});

const withVideos = (
  ids: string[],
  selectedVideoId: string | null,
): WorkspaceState => ({
  ...emptyWorkspace,
  videos: ids.map(video),
  selectedVideoId,
});

describe("videosAdded", () => {
  it("appends and selects the first new video when none is selected", () => {
    const next = workspaceReducer(emptyWorkspace, {
      type: "videosAdded",
      videos: [video("a"), video("b")],
    });

    expect(next.videos.map((v) => v.id)).toEqual(["a", "b"]);
    expect(next.selectedVideoId).toBe("a");
  });

  it("keeps the current selection when more videos arrive", () => {
    const next = workspaceReducer(withVideos(["a"], "a"), {
      type: "videosAdded",
      videos: [video("b")],
    });

    expect(next.selectedVideoId).toBe("a");
  });

  it("ignores an empty add", () => {
    expect(
      workspaceReducer(emptyWorkspace, { type: "videosAdded", videos: [] }),
    ).toBe(emptyWorkspace);
  });
});

describe("videoSelected", () => {
  it("selects a video that exists", () => {
    const next = workspaceReducer(withVideos(["a", "b"], "a"), {
      type: "videoSelected",
      id: "b",
    });

    expect(next.selectedVideoId).toBe("b");
  });

  it("ignores an unknown id or the current one", () => {
    const state = withVideos(["a"], "a");

    expect(workspaceReducer(state, { type: "videoSelected", id: "zzz" }))
      .toBe(state);
    expect(workspaceReducer(state, { type: "videoSelected", id: "a" }))
      .toBe(state);
  });
});

describe("videoRemoved", () => {
  it("shows the next video when the selected one goes", () => {
    const next = workspaceReducer(withVideos(["a", "b", "c"], "b"), {
      type: "videoRemoved",
      id: "b",
    });

    expect(next.videos.map((v) => v.id)).toEqual(["a", "c"]);
    expect(next.selectedVideoId).toBe("c");
  });

  it("shows the previous video when the selected last one goes", () => {
    const next = workspaceReducer(withVideos(["a", "b"], "b"), {
      type: "videoRemoved",
      id: "b",
    });

    expect(next.selectedVideoId).toBe("a");
  });

  it("clears the selection when the only video goes", () => {
    const next = workspaceReducer(withVideos(["a"], "a"), {
      type: "videoRemoved",
      id: "a",
    });

    expect(next.videos).toEqual([]);
    expect(next.selectedVideoId).toBeNull();
  });

  it("leaves the viewer alone when another video goes", () => {
    const next = workspaceReducer(withVideos(["a", "b"], "a"), {
      type: "videoRemoved",
      id: "b",
    });

    expect(next.selectedVideoId).toBe("a");
  });

  it("ignores an unknown id", () => {
    const state = withVideos(["a"], "a");

    expect(workspaceReducer(state, { type: "videoRemoved", id: "zzz" }))
      .toBe(state);
  });
});

describe("frames", () => {
  it("appends added frames in order", () => {
    const once = workspaceReducer(emptyWorkspace, {
      type: "framesAdded",
      frames: [frame("a")],
    });
    const twice = workspaceReducer(once, {
      type: "framesAdded",
      frames: [frame("b"), frame("c")],
    });

    expect(twice.frames.map((f) => f.id)).toEqual(["a", "b", "c"]);
  });

  it("removes a frame by id and ignores unknown ids", () => {
    const state = { ...emptyWorkspace, frames: [frame("a"), frame("b")] };

    expect(
      workspaceReducer(state, { type: "frameRemoved", id: "a" })
        .frames.map((f) => f.id),
    ).toEqual(["b"]);
    expect(workspaceReducer(state, { type: "frameRemoved", id: "zzz" }))
      .toBe(state);
  });

  it("moves a frame to a new index", () => {
    const state = {
      ...emptyWorkspace,
      frames: [frame("a"), frame("b"), frame("c")],
    };

    expect(
      workspaceReducer(state, { type: "frameMoved", id: "a", toIndex: 2 })
        .frames.map((f) => f.id),
    ).toEqual(["b", "c", "a"]);
  });

  it("returns the same state for a move that changes nothing", () => {
    const state = { ...emptyWorkspace, frames: [frame("a"), frame("b")] };

    for (const toIndex of [0, -5, Number.NaN]) {
      expect(
        workspaceReducer(state, { type: "frameMoved", id: "a", toIndex }),
      ).toBe(state);
    }
    expect(
      workspaceReducer(state, { type: "frameMoved", id: "zzz", toIndex: 1 }),
    ).toBe(state);
  });

  it("ignores an empty add", () => {
    expect(
      workspaceReducer(emptyWorkspace, { type: "framesAdded", frames: [] }),
    ).toBe(emptyWorkspace);
  });

  it("never changes the state it was given", () => {
    const state = withVideos(["a", "b"], "a");
    const snapshot = JSON.stringify(state);

    workspaceReducer(state, { type: "videoRemoved", id: "a" });
    workspaceReducer(state, { type: "framesAdded", frames: [frame("x")] });
    const withFrames = { ...state, frames: [frame("p"), frame("q")] };
    const framesBefore = withFrames.frames.map((f) => f.id);
    workspaceReducer(withFrames, { type: "frameMoved", id: "p", toIndex: 1 });

    expect(JSON.stringify(state)).toBe(snapshot);
    expect(withFrames.frames.map((f) => f.id)).toEqual(framesBefore);
  });
});

const song = (id: string): Song =>
  ({ id, file: new Blob([id]), src: `blob:${id}`, name: id });

const withSongs = (
  ids: string[],
  selectedSongId: string | null,
): WorkspaceState => ({
  ...emptyWorkspace,
  songs: ids.map(song),
  selectedSongId,
});

describe("songsAdded", () => {
  it("appends and picks the first new song when none is picked", () => {
    const next = workspaceReducer(emptyWorkspace,
      { type: "songsAdded", songs: [song("a"), song("b")] });

    expect(next.songs.map((s) => s.id)).toEqual(["a", "b"]);
    expect(next.selectedSongId).toBe("a");
  });

  it("keeps the picked song when more are added", () => {
    const next = workspaceReducer(withSongs(["a"], "a"),
      { type: "songsAdded", songs: [song("b")] });

    expect(next.selectedSongId).toBe("a");
  });

  it("changes nothing for an empty add", () => {
    const state = withSongs(["a"], "a");

    expect(workspaceReducer(state, { type: "songsAdded", songs: [] }))
      .toBe(state);
  });
});

describe("songSelected", () => {
  it("picks a song, or no music", () => {
    const picked = workspaceReducer(withSongs(["a", "b"], "a"),
      { type: "songSelected", id: "b" });
    const none = workspaceReducer(picked, { type: "songSelected", id: null });

    expect(picked.selectedSongId).toBe("b");
    expect(none.selectedSongId).toBeNull();
  });

  it.each([["an unknown song", "zz"], ["the song already picked", "a"]])(
    "ignores %s",
    (_, id) => {
      const state = withSongs(["a"], "a");

      expect(workspaceReducer(state, { type: "songSelected", id }))
        .toBe(state);
    },
  );
});

describe("songRemoved", () => {
  it("falls back to no music when the picked song goes", () => {
    const next = workspaceReducer(withSongs(["a", "b"], "a"),
      { type: "songRemoved", id: "a" });

    expect(next.songs.map((s) => s.id)).toEqual(["b"]);
    expect(next.selectedSongId).toBeNull();
  });

  it("keeps the pick when another song goes", () => {
    const next = workspaceReducer(withSongs(["a", "b"], "b"),
      { type: "songRemoved", id: "a" });

    expect(next.selectedSongId).toBe("b");
  });

  it("ignores an unknown song", () => {
    const state = withSongs(["a"], "a");

    expect(workspaceReducer(state, { type: "songRemoved", id: "zz" }))
      .toBe(state);
  });
});

describe("settingsChanged", () => {
  it("starts on the API's defaults", () => {
    expect(emptyWorkspace.settings).toEqual(DEFAULT_SETTINGS);
  });

  it("changes one setting and keeps the other", () => {
    const timed = workspaceReducer(emptyWorkspace,
      { type: "settingsChanged", settings: { secondsPerFrame: 8 } });
    const both = workspaceReducer(timed,
      { type: "settingsChanged", settings: { transition: "dissolve" } });

    expect(timed.settings)
      .toEqual({ ...DEFAULT_SETTINGS, secondsPerFrame: 8 });
    expect(both.settings)
      .toEqual({ secondsPerFrame: 8, transition: "dissolve" });
  });

  it("returns the same state when nothing changes", () => {
    expect(workspaceReducer(emptyWorkspace, {
      type: "settingsChanged",
      settings: { transition: DEFAULT_SETTINGS.transition },
    })).toBe(emptyWorkspace);
    expect(workspaceReducer(emptyWorkspace,
      { type: "settingsChanged", settings: {} })).toBe(emptyWorkspace);
  });
});
