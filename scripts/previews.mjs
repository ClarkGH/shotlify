// @ts-check
/* Renders the transition previews the Timing and transitions band shows:
 * for every transition in the contract, a 2-second clip of two sample
 * cards (public/transitions/<name>.mp4) and a still from halfway through
 * (<name>.jpg). Real ffmpeg xfade renders, so a preview can't drift from
 * what the render API makes. Run it again when the contract's list
 * changes; the files are committed.
 *
 * Usage: pnpm previews   (needs ffmpeg on the PATH)
 * Exit code 0 = written, 2 = couldn't run. */
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { Transition } from "../src/render/contract.ts";
import { runMain } from "./lib/server.mjs";

const OUT_DIR = path.join(import.meta.dirname, "..", "public", "transitions");
const SIZE = "320x180";
const HOLD_SECONDS = 0.5;
const CROSSFADE_SECONDS = 1;
const CLIP_SECONDS = HOLD_SECONDS * 2 + CROSSFADE_SECONDS;

/* Two plain cards with blocks in different places, so every transition
 * (wipes, slides, circles) is easy to read at a glance. */
const CARDS = [
  "color=c=0xE2A16B:s=" + SIZE + ":d=1," +
    "drawbox=x=40:y=40:w=90:h=90:color=0x7A3B1E:t=fill," +
    "drawbox=x=0:y=150:w=320:h=30:color=0xB5653A:t=fill",
  "color=c=0x4F7CAC:s=" + SIZE + ":d=1," +
    "drawbox=x=190:y=30:w=100:h=60:color=0xE8EEF2:t=fill," +
    "drawbox=x=0:y=110:w=320:h=70:color=0x24415E:t=fill",
];

/** Runs ffmpeg with an argument list (never a shell string).
 * @param {string[]} args */
const ffmpeg = (args) => {
  const result = spawnSync("ffmpeg",
    ["-nostdin", "-hide_banner", "-loglevel", "error", "-y", ...args]);
  if (result.error) {
    throw new Error(
      `ffmpeg didn't start (is it installed?): ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`ffmpeg failed: ${String(result.stderr).trim()}`);
  }
};

/** @param {string} lavfi @param {string} file */
const card = (lavfi, file) =>
  ffmpeg(["-f", "lavfi", "-i", lavfi, "-frames:v", "1", file]);

/** @param {string} name @param {string} a @param {string} b */
const clip = (name, a, b) =>
  ffmpeg([
    "-loop", "1", "-t", String(CLIP_SECONDS - HOLD_SECONDS), "-i", a,
    "-loop", "1", "-t", String(CLIP_SECONDS - HOLD_SECONDS), "-i", b,
    "-filter_complex",
    `[0][1]xfade=transition=${name}:duration=${CROSSFADE_SECONDS}:` +
      `offset=${HOLD_SECONDS},format=yuv420p`,
    "-r", "25",
    "-c:v", "libx264", "-crf", "26",
    // Set, not guessed: x264 picks a level from the size alone, and a
    // noisy clip (dissolve) then breaks it and strict players refuse it.
    "-level", "3.0",
    "-movflags", "+faststart",
    "-an",
    path.join(OUT_DIR, `${name}.mp4`),
  ]);

/** @param {string} name */
const still = (name) =>
  ffmpeg([
    "-ss", String(HOLD_SECONDS + CROSSFADE_SECONDS / 2),
    "-i", path.join(OUT_DIR, `${name}.mp4`),
    "-frames:v", "1",
    // JPEG: dissolve's noise is ~150 KB as a PNG, ~30 KB as this.
    "-q:v", "4",
    path.join(OUT_DIR, `${name}.jpg`),
  ]);

const main = async () => {
  await mkdir(OUT_DIR, { recursive: true });
  const work = await mkdtemp(path.join(os.tmpdir(), "shotlify-previews-"));
  try {
    const [a, b] = CARDS.map((lavfi, i) => {
      const file = path.join(work, `card-${i}.png`);
      card(lavfi, file);
      return file;
    });
    if (a === undefined || b === undefined) throw new Error("no cards");
    for (const name of Transition.options) {
      clip(name, a, b);
      still(name);
      console.log(`  ${name}`);
    }
  } finally {
    await rm(work, { recursive: true, force: true });
  }
  console.log(`previews: wrote ${Transition.options.length} to ${OUT_DIR}`);
  return 0;
};

runMain("previews", main);
