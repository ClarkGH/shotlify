import { useEffect, useRef, type JSX } from "react";

import { env } from "../env/client.mjs";
import { videoUrl } from "../render/api";
import { createRenderClient } from "../render/client";
import { announcement } from "../render/copy";
import { useRender } from "../render/useRender";
import { useAnnounce } from "./announce";
import CreateBar from "./CreateBar";
import FrameStrip from "./FrameStrip";
import SlideshowResult from "./SlideshowResult";
import { useWorkspace } from "./useWorkspace";
import MusicPicker from "./MusicPicker";
import SlideshowSettings from "./SlideshowSettings";
import VideoPicker from "./VideoPicker";
import Viewer from "./Viewer";

export type WorkspaceProps = {
  renderApiOrigin?: string;
  makeRenderClient?: typeof createRenderClient;
};

export const TAGLINE =
  "Welcome to Shotlify. Capture frames from your videos " +
  "and create slideshows with them.";

/* The light-table workspace from the design canvas: viewer and video list
 * side by side (stacking on narrow screens), the frame strip below, and
 * the create bar at the bottom. Layout only; state lives in useWorkspace.
 * Lives here, not in src/pages/, because every file under pages/ becomes
 * a route (a spec there would ship as a page). Must be inside
 * AnnounceProvider. */
const Workspace = ({
  renderApiOrigin = env.NEXT_PUBLIC_RENDER_API_URL,
  makeRenderClient = createRenderClient,
}: WorkspaceProps): JSX.Element => {
  const workspace = useWorkspace();
  const render = useRender(renderApiOrigin, makeRenderClient);
  const { announce } = useAnnounce();
  const barRef = useRef<HTMLElement>(null);

  const spoken = announcement(render.state);
  useEffect(() => {
    if (spoken) announce(spoken);
  }, [spoken, announce]);

  const done = render.state.kind === "done" ? render.state : null;

  const editFrames = () => {
    render.edit();
    // The pressed button is about to disappear; Create stays.
    barRef.current?.querySelector("button")?.focus();
  };

  return (
    <div className="flex min-h-screen flex-col">
      <div
        className={
          `mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-7
          px-4 pt-8 pb-10 sm:px-10`
        }
      >
        <header className="flex flex-wrap items-baseline gap-x-6 gap-y-1.5">
          <h1 className="m-0 font-display text-5xl leading-none font-light">
            Shotlify
          </h1>
          <p className="m-0 text-[#56615e]">{TAGLINE}</p>
        </header>

        <main className="flex flex-col gap-7">
          <div className="flex flex-wrap items-start gap-8">
            <div className="min-w-0 flex-[999_1_560px]">
              <Viewer
                video={workspace.selectedVideo}
                onCapture={workspace.capture}
              />
            </div>
            <aside
              aria-label="Video and music"
              className="flex min-w-0 flex-[1_1_260px] flex-col gap-6"
            >
              <VideoPicker
                videos={workspace.videos}
                selectedId={workspace.selectedVideoId}
                onSelect={workspace.selectVideo}
                onAdd={workspace.addVideos}
                onRemove={workspace.removeVideo}
              />
              <MusicPicker
                songs={workspace.songs}
                selectedId={workspace.selectedSongId}
                onSelect={workspace.selectSong}
                onAdd={workspace.addSongs}
                onRemove={workspace.removeSong}
              />
            </aside>
          </div>

          <FrameStrip
            frames={workspace.frames}
            onMove={workspace.moveFrame}
            onRemove={workspace.removeFrame}
            onAddPhotos={workspace.addPhotos}
          />

          <SlideshowSettings
            settings={workspace.settings}
            frameCount={workspace.frames.length}
            onChange={workspace.changeSettings}
          />

          {done && renderApiOrigin && (
            <SlideshowResult
              src={videoUrl(renderApiOrigin, done.id)}
              downloadHref={videoUrl(renderApiOrigin, done.id,
                { download: true })}
              onDownload={render.downloaded}
              onEdit={editFrames}
            />
          )}
        </main>
      </div>

      <CreateBar
        frameCount={workspace.frames.length}
        render={render.state}
        available={render.available}
        onCreate={() =>
          render.create({
            frames: workspace.frames.map((frame) => frame.blob),
            music: workspace.selectedSong?.file ?? null,
            settings: workspace.settings,
          })}
        onRetry={render.retry}
        sectionRef={barRef}
      />
    </div>
  );
};

export default Workspace;
