import { useId, type JSX } from "react";

import Button from "../common/components/Button";
import buttonStyles from "../common/components/Button.module.css";
import { RENDER_COPY } from "../render/copy";

/* Download is a plain link: the API sends Content-Disposition: attachment,
 * so the page stays (the `download` attribute is ignored across
 * origins). */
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
