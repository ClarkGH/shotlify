// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type Upload } from "../render/api";
import {
  type createRenderClient,
  type RenderState,
} from "../render/client";
import { MAX_MUSIC_BYTES } from "../render/contract";
import { RENDER_COPY } from "../render/copy";
import { stubImagePipeline } from "../test/imagePipeline";
import { stubObjectUrls } from "../test/objectUrls";
import { AnnounceProvider, REANNOUNCE_DELAY_MS } from "./announce";
import { songTooBigMessage } from "./model";
import Workspace, { TAGLINE, type WorkspaceProps } from "./Workspace";

const ORIGIN = "http://localhost:4000";
const JOB = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";

const fakeRenderClient = () => {
  let onChange: (state: RenderState) => void = () => undefined;
  const client = {
    state: { kind: "idle" } as RenderState,
    start: vi.fn(() => true),
    resume: vi.fn(() => false),
    retry: vi.fn(() => true),
    reset: vi.fn(),
    forget: vi.fn(),
    dispose: vi.fn(),
  };
  const make = vi.fn<typeof createRenderClient>((options) => {
    onChange = options.onChange;
    return client;
  });
  const to = (state: RenderState) => act(() => onChange(state));
  return { client, make, to };
};

/* The whole page, wired: real reducer, real FileReader (jsdom), real
 * components. Only the browser's file dialog and the render API are
 * skipped. */
const renderPage = (
  props: WorkspaceProps = {
    renderApiOrigin: ORIGIN,
    makeRenderClient: fakeRenderClient().make,
  },
) =>
  render(
    <AnnounceProvider>
      <Workspace {...props} />
    </AnnounceProvider>,
  );

const pick = (label: string, files: File[]) => {
  const input = screen.getByLabelText<HTMLInputElement>(label);
  Object.defineProperty(input, "files", { value: files, configurable: true });
  fireEvent.change(input);
};

const photo = (name: string, body = "x") =>
  new File([body], name, { type: "image/png" });
const clip = (name: string, body = "x") =>
  new File([body], name, { type: "video/webm" });

/* Real timers here (FileReader is async), so wait out the announcer. */
const spoken = async () => {
  await act(
    () =>
      new Promise((resolve) => {
        setTimeout(resolve, REANNOUNCE_DELAY_MS + 10);
      }),
  );
  return screen.getByRole("status").textContent;
};

/* The fake's start is typed with no arguments; read its one argument as
 * the real client's. */
const startCall = (client: { start: { mock: { calls: unknown[][] } } }) =>
  client.start.mock.calls[0]?.[0] as Upload;

const videoSelect = () =>
  screen.getByRole<HTMLSelectElement>("combobox", { name: "Video" });

const createButton = () =>
  screen.getByRole("button", { name: "Create slideshow" });

describe("Workspace page", () => {
  let urls: ReturnType<typeof stubObjectUrls>;

  beforeEach(() => {
    urls = stubObjectUrls();
    stubImagePipeline();
  });

  afterEach(() => {
    urls.restore();
  });

  it("starts empty: tagline, viewer hint, strip hint, create blocked", () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Shotlify" }))
      .toBeTruthy();
    expect(screen.getByText(TAGLINE)).toBeTruthy();
    expect(
      screen.getByText(
        "Add a video, pause on a moment you like, and capture it.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("View your slideshow's frames here"))
      .toBeTruthy();
    expect(createButton().getAttribute("aria-disabled")).toBe("true");
  });

  it("adds photos as frames, announces, and unblocks create", async () => {
    renderPage();

    pick("Add photos", [photo("a.png"), photo("b.png")]);

    await waitFor(() => {
      expect(screen.getAllByRole("listitem")).toHaveLength(2);
    });
    expect(await spoken()).toBe("Frame 2 added.");
    expect(createButton().getAttribute("aria-disabled")).toBeNull();
  });

  it("keeps good photos and announces the one that failed", async () => {
    renderPage();

    pick("Add photos", [photo("good.png"), photo("empty.png", "")]);

    await waitFor(() => {
      expect(screen.getAllByRole("listitem")).toHaveLength(1);
    });
    expect(await spoken()).toBe(
      "Couldn't read empty.png: the file is empty",
    );
  });

  it("shows the first added video and keeps it when more arrive", async () => {
    renderPage();

    pick("Add video", [clip("ceremony.webm"), clip("toasts.webm")]);

    await waitFor(() => {
      expect(document.querySelector("video")?.getAttribute("aria-label"))
        .toBe("ceremony.webm");
    });
    expect(videoSelect().value).toBe(
      screen.getByRole<HTMLOptionElement>("option", { name: "ceremony.webm" })
        .value,
    );
  });

  it("plays videos from blob: URLs, not file reads", async () => {
    renderPage();

    pick("Add video", [clip("ceremony.webm")]);

    await waitFor(() => {
      expect(document.querySelector("video")?.getAttribute("src"))
        .toBe("blob:test/1");
    });
  });

  it("keeps good videos and announces the one that failed", async () => {
    renderPage();

    pick("Add video", [clip("good.webm"), clip("empty.webm", "")]);

    await screen.findByRole("option", { name: "good.webm" });
    expect(screen.queryByRole("option", { name: "empty.webm" })).toBeNull();
    expect(await spoken()).toBe(
      "Couldn't read empty.webm: the file is empty",
    );
  });

  it("releases a removed video's URL and keeps the others", async () => {
    renderPage();
    pick("Add video", [clip("ceremony.webm"), clip("toasts.webm")]);
    await screen.findByRole("option", { name: "toasts.webm" });

    fireEvent.click(
      screen.getByRole("button", { name: "Remove video ceremony.webm" }),
    );

    await waitFor(() => {
      expect(urls.revoke).toHaveBeenCalledWith("blob:test/1");
    });
    expect(urls.revoke).toHaveBeenCalledTimes(1);
    expect(document.querySelector("video")?.getAttribute("src"))
      .toBe("blob:test/2");
  });

  it("switches the viewer when another video is picked", async () => {
    renderPage();
    pick("Add video", [clip("ceremony.webm"), clip("toasts.webm")]);
    const toasts = await screen.findByRole<HTMLOptionElement>("option",
      { name: "toasts.webm" });

    fireEvent.change(videoSelect(), { target: { value: toasts.value } });

    expect(document.querySelector("video")?.getAttribute("aria-label"))
      .toBe("toasts.webm");
  });

  it("shows the next video when the one on screen is removed", async () => {
    renderPage();
    pick("Add video", [clip("ceremony.webm"), clip("toasts.webm")]);
    await screen.findByRole("option", { name: "toasts.webm" });

    fireEvent.click(
      screen.getByRole("button", { name: "Remove video ceremony.webm" }),
    );

    expect(document.querySelector("video")?.getAttribute("aria-label"))
      .toBe("toasts.webm");
  });

  it("removes a frame and blocks create again when none are left", async () => {
    renderPage();
    pick("Add photos", [photo("a.png")]);
    await screen.findByRole("button", { name: "Remove frame 1 of 1" });

    fireEvent.click(
      screen.getByRole("button", { name: "Remove frame 1 of 1" }),
    );

    expect(screen.getByText("View your slideshow's frames here"))
      .toBeTruthy();
    expect(createButton().getAttribute("aria-disabled")).toBe("true");
    expect(await spoken()).toBe("Frame removed. 0 left.");
  });

  it("captures a frame from the video into the strip", async () => {
    renderPage();
    pick("Add video", [clip("ceremony.webm")]);
    const video = await waitFor(() => {
      const element = document.querySelector("video");
      if (!element) throw new Error("no video yet");
      return element;
    });
    Object.defineProperty(video, "videoWidth", { value: 640 });
    Object.defineProperty(video, "videoHeight", { value: 360 });
    fireEvent.loadedData(video);

    fireEvent.click(screen.getByRole("button", { name: "Capture this frame" }));

    // The video took blob:test/1; the JPEG is the next one.
    const tile = await screen.findByRole("img", {
      name: "Frame 1, from ceremony.webm at 00:00",
    });
    expect(tile.getAttribute("src")).toBe("blob:test/2");
    expect(urls.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: "image/jpeg" }),
    );
    expect(await spoken()).toBe("Frame 1 added.");
  });

  it("shows the re-encoded JPEG, never the uploaded file", async () => {
    renderPage();
    const original = photo("a.png");

    pick("Add photos", [original]);

    await screen.findByRole("img", { name: "Frame 1, photo a.png" });
    expect(urls.create).toHaveBeenCalledTimes(1);
    expect(urls.create).not.toHaveBeenCalledWith(original);
    expect(urls.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: "image/jpeg" }),
    );
  });

  it("keeps good photos and names the one that won't open", async () => {
    renderPage();

    pick("Add photos", [photo("good.png"), photo("photo.heic", "corrupt")]);

    await waitFor(() => {
      expect(screen.getAllByRole("listitem")).toHaveLength(1);
    });
    expect(await spoken()).toBe(
      "Couldn't open photo.heic. Try a JPEG or PNG.",
    );
  });

  it("shows photos from blob: URLs and releases a removed one", async () => {
    renderPage();
    pick("Add photos", [photo("a.png"), photo("b.png")]);
    const first = await screen.findByRole("img", {
      name: "Frame 1, photo a.png",
    });
    expect(first.getAttribute("src")).toBe("blob:test/1");

    fireEvent.click(
      screen.getByRole("button", { name: "Remove frame 1 of 2" }),
    );

    await waitFor(() => {
      expect(urls.revoke).toHaveBeenCalledWith("blob:test/1");
    });
    expect(urls.revoke).toHaveBeenCalledTimes(1);
    // b.png moved up to position 1, and its alt text followed.
    expect(
      screen.getByRole("img", { name: "Frame 1, photo b.png" })
        .getAttribute("src"),
    ).toBe("blob:test/2");
  });
});

describe("Workspace render flow", () => {
  let urls: ReturnType<typeof stubObjectUrls>;

  beforeEach(() => {
    urls = stubObjectUrls();
    stubImagePipeline();
  });

  afterEach(() => {
    urls.restore();
  });

  const withFrames = async () => {
    const fake = fakeRenderClient();
    const page = renderPage({ renderApiOrigin: ORIGIN,
      makeRenderClient: fake.make });
    pick("Add photos", [photo("a.png"), photo("b.png")]);
    await waitFor(() => {
      expect(screen.getAllByRole("listitem")).toHaveLength(2);
    });
    return { ...fake, page };
  };

  it("blocks Create with a reason when no render API is set", () => {
    renderPage({});

    expect(createButton().getAttribute("aria-disabled")).toBe("true");
  });

  it("makes one client for the API, resumes, and disposes on unmount",
    async () => {
      const { make, client, page } = await withFrames();

      expect(make).toHaveBeenCalledTimes(1);
      expect(make.mock.calls[0]?.[0].origin).toBe(ORIGIN);
      expect(client.resume).toHaveBeenCalled();
      page.unmount();
      expect(client.dispose).toHaveBeenCalled();
    });

  it("sends the frames' blobs, in strip order, on Create", async () => {
    const { client } = await withFrames();

    fireEvent.click(createButton());

    expect(client.start).toHaveBeenCalledTimes(1);
    const { frames: sent } = startCall(client);
    expect(sent).toHaveLength(2);
    expect(sent.every((blob) => blob instanceof Blob)).toBe(true);
    expect(startCall(client).music).toBeNull();
  });

  it("sends the picked song's file with the frames", async () => {
    const { client } = await withFrames();
    const song = new File(["OggS"], "lullaby.ogg", { type: "audio/ogg" });
    pick("Add music", [song]);
    await screen.findByLabelText("Preview lullaby.ogg");

    fireEvent.click(createButton());

    expect(startCall(client).music).toBe(song);
  });

  it("announces a song that's too big and never adds it", async () => {
    const { client } = await withFrames();
    const song = new File(["x"], "long.mp3", { type: "audio/mpeg" });
    Object.defineProperty(song, "size", { value: MAX_MUSIC_BYTES + 1 });
    const urlsBefore = urls.create.mock.calls.length;

    pick("Add music", [song]);

    expect(await spoken()).toBe(songTooBigMessage("long.mp3"));
    expect(screen.queryByLabelText("Preview long.mp3")).toBeNull();
    expect(urls.create.mock.calls).toHaveLength(urlsBefore);
    fireEvent.click(createButton());
    expect(startCall(client).music).toBeNull();
  });

  it("sends the picked time and transition on Create", async () => {
    const { client } = await withFrames();
    fireEvent.change(
      screen.getByRole("combobox", { name: "Time per photo" }),
      { target: { value: "8" } },
    );
    fireEvent.change(
      screen.getByRole("combobox", { name: "Transition" }),
      { target: { value: "fadeblack" } },
    );

    fireEvent.click(createButton());

    expect(startCall(client).settings)
      .toEqual({ secondsPerFrame: 8, transition: "fadeblack" });
  });

  it("sends no song once No music is picked again", async () => {
    const { client } = await withFrames();
    pick("Add music", [new File(["OggS"], "a.ogg", { type: "audio/ogg" })]);
    fireEvent.change(
      screen.getByRole("combobox", { name: "Music" }),
      { target: { value: "" } },
    );

    fireEvent.click(createButton());

    expect(startCall(client).music).toBeNull();
  });

  it("shows upload progress, blocks Create, and announces the stage once",
    async () => {
      const { to } = await withFrames();

      to({ kind: "uploading", progress: 0.42 });

      const bar = screen.getByRole("progressbar", { name: "Upload progress" });
      expect(bar.getAttribute("value")).toBe("42");
      expect(createButton().getAttribute("aria-disabled")).toBe("true");
      expect(await spoken()).toBe("Uploading frames");
    });

  it("shows the finished slideshow with play and download addresses",
    async () => {
      const { to, client } = await withFrames();

      to({ kind: "done", id: JOB, expiresAt: null });

      const result = screen.getByRole("region", { name: "Your slideshow" });
      expect(result.querySelector("video")?.getAttribute("src"))
        .toBe(`${ORIGIN}/jobs/${JOB}/video`);
      const download = screen.getByRole("link", {
        name: "Download slideshow",
      });
      expect(download.getAttribute("href"))
        .toBe(`${ORIGIN}/jobs/${JOB}/video?download=1`);
      expect(await spoken()).toBe("Your slideshow is ready");

      download.addEventListener("click", (event) => event.preventDefault());
      fireEvent.click(download);
      expect(client.forget).toHaveBeenCalledTimes(1);
    });

  it("Edit frames resets and puts focus back on Create", async () => {
    const { to, client } = await withFrames();
    to({ kind: "done", id: JOB, expiresAt: null });

    fireEvent.click(screen.getByRole("button", { name: "Edit frames" }));
    to({ kind: "idle" });

    expect(client.reset).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(createButton());
    expect(screen.queryByRole("region", { name: "Your slideshow" }))
      .toBeNull();
  });

  it("turns Create into Try again when the API can't be reached",
    async () => {
      const { to, client } = await withFrames();
      createButton().focus();

      to({ kind: "unreachable", id: JOB });

      const retry = screen.getByRole("button", { name: RENDER_COPY.retry });
      expect(document.activeElement).toBe(retry);
      fireEvent.click(retry);
      expect(client.retry).toHaveBeenCalledTimes(1);
      expect(client.start).not.toHaveBeenCalled();
    });

  it("speaks what to do when a full queue's retry is used up", async () => {
    const { to } = await withFrames();

    to({ kind: "rejected", error: "queue_full", retrying: true });
    expect(await spoken()).toMatch(/^Lots of slideshows in line\. Trying/);
    to({ kind: "uploading", progress: 0 });
    to({ kind: "rejected", error: "queue_full", retrying: false });

    expect(await spoken()).toMatch(/Try again in a little while\.$/);
  });

  it.each([
    [{ kind: "failed", id: JOB, error: "render_failed" }],
    [{ kind: "lost", id: JOB }],
    [{ kind: "rejected", error: "queue_full", retrying: false }],
  ] as RenderState[][])("lets the user create again after %o",
    async (state) => {
      const { to } = await withFrames();

      to(state);

      expect(createButton().getAttribute("aria-disabled")).toBeNull();
    });
});
