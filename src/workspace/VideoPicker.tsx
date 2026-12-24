import { useId, useRef, type JSX } from "react";

import FilePicker from "../common/components/FilePicker";
import { useAnnounce } from "./announce";
import { videoRemovedMessage } from "./model";
import { PICKER_CLASSES } from "./pickerStyles";
import { type Video } from "./types";
import { useFocusAfterChange } from "./useFocusAfterChange";

/* The rail's Video group: a native select picks what the viewer shows,
 * Add video opens the user's files, Remove takes out the picked video.
 * The heading names the select, so there's one "Video" on screen and to
 * a screen reader. After a remove, focus goes back to the select.
 * Choosing the next selection is the page's job. */
export type VideoPickerProps = {
  videos: readonly Video[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAdd: (files: File[]) => void;
  onRemove: (id: string) => void;
};

/* Any video type the browser offers; the Viewer handles ones it can't
 * play. */
export const VIDEO_TYPES = "video/*";

const VideoPicker = ({
  videos,
  selectedId,
  onSelect,
  onAdd,
  onRemove,
}: VideoPickerProps): JSX.Element => {
  const { announce } = useAnnounce();
  const headingId = useId();
  const selectRef = useRef<HTMLSelectElement>(null);
  const selected = videos.find((video) => video.id === selectedId) ?? null;
  const focusSelectAfterChange = useFocusAfterChange(selectRef, videos);

  const handleRemove = (video: Video) => {
    const message = videoRemovedMessage(videos, video.id, selectedId);
    if (message) announce(message);
    focusSelectAfterChange();
    onRemove(video.id);
  };

  return (
    <section aria-labelledby={headingId} className={PICKER_CLASSES.group}>
      <h2 id={headingId} className={PICKER_CLASSES.heading}>Video</h2>
      <select
        ref={selectRef}
        aria-labelledby={headingId}
        value={selected?.id ?? ""}
        onChange={(event) => onSelect(event.currentTarget.value)}
        className={PICKER_CLASSES.select}
      >
        {videos.length === 0 && <option value="">No videos yet</option>}
        {videos.map((video) => (
          <option key={video.id} value={video.id}>{video.name}</option>
        ))}
      </select>
      <div className={PICKER_CLASSES.actions}>
        <FilePicker
          label="Add video"
          accept={VIDEO_TYPES}
          multiple
          variant="secondary"
          onFilesChosen={onAdd}
        />
        {selected && (
          <button
            type="button"
            aria-label={`Remove video ${selected.name}`}
            onClick={() => handleRemove(selected)}
            className={PICKER_CLASSES.remove}
          >
            Remove
          </button>
        )}
      </div>
    </section>
  );
};

export default VideoPicker;
