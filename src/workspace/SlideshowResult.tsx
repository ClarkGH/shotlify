import { useId } from "react";

import Button from "../common/components/Button";
import buttonStyles from "../common/components/Button.module.css";
import { RENDER_COPY } from "../render/copy";

/* The finished slideshow, between the frame strip and the create bar:
 * a player, "Download slideshow", and "Edit frames". Shown only while the
 * render is done. It doesn't take focus when it appears (the page
 * announces "ready" instead), so nothing jumps under the user.
 *
 * Download is a plain link styled as the main button: the API answers it
 * with Content-Disposition: attachment, so the browser saves the file and
 * the page stays. (The `download` attribute does nothing across origins.)
 * The player streams the same video with Range requests. */
export type SlideshowResultProps = {
  src: string;
  downloadHref: string;
  onDownload: () => void;
  onEdit: () => void;
};

const SlideshowResult = ({
  src,
  downloadHref,
  onDownload,
  onEdit,
}: SlideshowResultProps): JSX.Element => {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="m-0 text-xl font-bold text-[#1e2422]">
        {RENDER_COPY.resultHeading}
      </h2>
      <video
        controls
        preload="metadata"
        src={src}
        aria-labelledby={headingId}
        className="aspect-video w-full max-w-[720px] bg-black"
      />
      <div className="flex flex-wrap gap-3">
        <a
          href={downloadHref}
          onClick={onDownload}
          className={`${buttonStyles.button} no-underline`}
          data-variant="main"
          data-size="regular"
        >
          {RENDER_COPY.download}
        </a>
        <Button variant="secondary" onClick={onEdit}>
          {RENDER_COPY.edit}
        </Button>
      </div>
    </section>
  );
};

export default SlideshowResult;
