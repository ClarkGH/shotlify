import { useId, useRef, type JSX } from "react";

import FilePicker from "../common/components/FilePicker";
import { useAnnounce } from "./announce";
import { songRemovedMessage } from "./model";
import { PICKER_CLASSES } from "./pickerStyles";
import { type Song } from "./types";
import { useFocusAfterChange } from "./useFocusAfterChange";

/* The rail's Music group, built like VideoPicker: a native select picks
 * the slideshow's song ("No music" first), the browser's own player
 * previews it, Add music opens the user's files, Remove takes out the
 * picked song. Sound only starts when the user presses play (WCAG
 * 1.4.2). */
export type MusicPickerProps = {
  songs: readonly Song[];
  /* null: no music */
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onAdd: (files: File[]) => void;
  onRemove: (id: string) => void;
};

/* What the API takes; it checks the bytes, this only filters the dialog. */
export const MUSIC_TYPES = "audio/mpeg,audio/ogg,.mp3,.ogg";

const NO_MUSIC = "";

const MusicPicker = ({
  songs,
  selectedId,
  onSelect,
  onAdd,
  onRemove,
}: MusicPickerProps): JSX.Element => {
  const { announce } = useAnnounce();
  const headingId = useId();
  const hintId = useId();
  const selectRef = useRef<HTMLSelectElement>(null);
  const selected = songs.find((song) => song.id === selectedId) ?? null;
  const focusSelectAfterChange = useFocusAfterChange(selectRef, songs);

  const handleRemove = (song: Song) => {
    announce(songRemovedMessage());
    focusSelectAfterChange();
    onRemove(song.id);
  };

  return (
    <section aria-labelledby={headingId} className={PICKER_CLASSES.group}>
      <h2 id={headingId} className={PICKER_CLASSES.heading}>Music</h2>
      <select
        ref={selectRef}
        aria-labelledby={headingId}
        aria-describedby={hintId}
        value={selected?.id ?? NO_MUSIC}
        onChange={(event) => {
          const { value } = event.currentTarget;
          onSelect(value === NO_MUSIC ? null : value);
        }}
        className={PICKER_CLASSES.select}
      >
        <option value={NO_MUSIC}>No music</option>
        {songs.map((song) => (
          <option key={song.id} value={song.id}>{song.name}</option>
        ))}
      </select>
      {selected && (
        // key: a new song gets a fresh player, so the old one stops.
        <audio
          key={selected.id}
          controls
          preload="metadata"
          src={selected.src}
          aria-label={`Preview ${selected.name}`}
          className="min-h-11 w-full"
        />
      )}
      <p id={hintId} className={PICKER_CLASSES.hint}>
        Loops if it&apos;s short, fades out at the end.
      </p>
      <div className={PICKER_CLASSES.actions}>
        <FilePicker
          label="Add music"
          accept={MUSIC_TYPES}
          multiple
          variant="secondary"
          onFilesChosen={onAdd}
        />
        {selected && (
          <button
            type="button"
            aria-label={`Remove song ${selected.name}`}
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

export default MusicPicker;
