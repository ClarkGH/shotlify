/* The job API's promise to its clients: what each response looks like
 * and every error code. Shotlify keeps a copy of this file and of
 * contract.schema.json (made from it), and each repo has a spec that
 * fails if the two drift. So: zod and nothing else, no imports from this
 * repo. Change it here, run `pnpm contract`, copy both files over.
 *
 * Routes:
 *   POST /jobs            multipart, one file per frame and an optional
 *                         song (MUSIC_FIELD) → 202 JobCreated
 *   GET  /jobs/:id        → 200 JobStatusResponse
 *   GET  /jobs/:id/video  → 200/206 video/mp4 (?download=1 to save it)
 *   GET  /health          → 200 Health
 * Any other answer has an ErrorResponse body. */
import { z } from "zod";

/* What crypto.randomUUID() makes: version 4, lowercase. */
export const JOB_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export const JobId = z.string().regex(JOB_ID);

export const JobStatus = z.enum(["queued", "rendering", "done", "failed"]);

/* Why a job failed; only set when its status is "failed". */
export const FailureCode = z.enum(["render_failed", "render_timeout"]);

/* Every code an error response can carry, by HTTP status:
 * 400 bad_request (not a usable upload), no_images, invalid_order (frame
 *     fields with gaps or repeats), unsupported_type, unreadable_header,
 *     unsupported_music (the song isn't an MP3 or Ogg)
 * 413 too_many_images, image_too_large, total_too_large, too_many_pixels,
 *     music_too_large
 * 415 unsupported_body (not multipart)
 * 404 not_found (unknown or expired job, or the video of a failed job:
 *     there will never be one)   409 not_ready (no video yet; poll on)
 * 503 queue_full (with a Retry-After header)   500 internal */
export const ErrorCode = z.enum([
  "bad_request",
  "no_images",
  "invalid_order",
  "unsupported_type",
  "unreadable_header",
  "unsupported_music",
  "too_many_images",
  "image_too_large",
  "total_too_large",
  "too_many_pixels",
  "music_too_large",
  "unsupported_body",
  "not_found",
  "not_ready",
  "queue_full",
  "internal",
]);

export const JobCreated = z.object({
  id: JobId,
  status: z.literal("queued"),
});

export const JobStatusResponse = z.object({
  id: JobId,
  status: JobStatus,
  /* null unless status is "failed". */
  error: FailureCode.nullable(),
  /* Epoch ms when a finished job and its video are deleted; null until
   * the job is done or failed. */
  expiresAt: z.int().nonnegative().nullable(),
});

export const ErrorResponse = z.object({
  error: ErrorCode,
  /* The frame at fault, 0-based, when one frame is the problem. */
  index: z.int().nonnegative().optional(),
});

export const Health = z.object({
  status: z.literal("ok"),
  /* Jobs waiting to render. */
  queueDepth: z.int().nonnegative(),
});

export type JobStatus = z.infer<typeof JobStatus>;
export type FailureCode = z.infer<typeof FailureCode>;
export type ErrorCode = z.infer<typeof ErrorCode>;
export type JobCreated = z.infer<typeof JobCreated>;
export type JobStatusResponse = z.infer<typeof JobStatusResponse>;
export type ErrorResponse = z.infer<typeof ErrorResponse>;
export type Health = z.infer<typeof Health>;
export type Transition = z.infer<typeof Transition>;
export type Settings = z.infer<typeof Settings>;

/* The optional file field with the song, MP3 or Ogg. It loops to fill
 * the video and fades out at the end. */
export const MUSIC_FIELD = "music";
/* Here, not in limits.ts, so Shotlify can refuse a big song before
 * uploading it. A five-minute MP3 at the highest common bitrate is
 * ~12 MB. */
export const MAX_MUSIC_BYTES = 25 * 1024 * 1024;

/* The optional text field with the slideshow's settings, as JSON:
 * {"secondsPerFrame":5,"transition":"fade"}. Missing means the defaults;
 * anything that isn't exactly a Settings is bad_request. */
export const SETTINGS_FIELD = "settings";

/* From 3: the crossfade takes 1 second of each frame, and the song's
 * fade-out takes 2. */
export const SECONDS_PER_FRAME = [3, 4, 5, 6, 8, 10] as const;
export const SecondsPerFrame = z.literal(SECONDS_PER_FRAME);

/* ffmpeg xfade names, all in ffmpeg 4.3 (the oldest the API runs on). */
export const Transition = z.enum([
  "fade",
  "fadeblack",
  "fadewhite",
  "wipeleft",
  "slideleft",
  "circleopen",
  "dissolve",
  "pixelize",
]);

export const Settings = z.strictObject({
  secondsPerFrame: SecondsPerFrame,
  transition: Transition,
});

export const DEFAULT_SETTINGS: Settings = {
  secondsPerFrame: 5,
  transition: "fade",
};

/* Multipart field names: one file per frame, its position in the name,
 * so order never depends on how parts arrive. frame-000, frame-001, … */
export const frameField = (index: number): string =>
  `frame-${String(index).padStart(3, "0")}`;

const FRAME_FIELD = /^frame-(\d{3})$/;

/* A field name's frame index, or null if it isn't a frame field. */
export const frameIndex = (field: string): number | null => {
  const digits = FRAME_FIELD.exec(field)?.[1];
  return digits === undefined ? null : Number(digits);
};

/* Every schema by name, for contract.schema.json. */
export const contractSchemas = (): z.core.$ZodRegistry<{ id: string }> => {
  const registry = z.registry<{ id: string }>();
  const named = {
    JobId, JobStatus, FailureCode, ErrorCode,
    JobCreated, JobStatusResponse, ErrorResponse, Health, Settings,
  };
  for (const [id, schema] of Object.entries(named)) {
    registry.add(schema, { id });
  }
  return registry;
};

/* contract.schema.json's exact text. */
export const contractJson = (): string =>
  `${JSON.stringify(z.toJSONSchema(contractSchemas()), null, 2)}\n`;
