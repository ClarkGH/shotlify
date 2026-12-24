/* Shared by VideoPicker and MusicPicker so the two groups can't drift
 * apart. Contrast: #56615e border on white is 6.4:1 (over the 3:1 for
 * controls). */
const FOCUS =
  `focus-visible:outline-[3px] focus-visible:outline-solid
  focus-visible:outline-offset-2 focus-visible:outline-[#1e2422]`;

export const PICKER_CLASSES = {
  group: "flex flex-col gap-2 border-t border-[#c9d1ce] pt-3",
  heading: "m-0 text-xl font-bold text-[#1e2422]",
  select:
    `min-h-12 w-full cursor-pointer rounded-lg border-2 border-solid
    border-[#56615e] bg-white px-3 text-[17px] text-[#1e2422] ${FOCUS}`,
  actions: "flex flex-wrap items-center gap-x-4 gap-y-2 pt-1",
  remove:
    `min-h-11 cursor-pointer px-1 text-[15px] text-[#56615e] underline
    underline-offset-[0.2em] hover:text-[#1e2422] ${FOCUS}`,
  hint: "m-0 text-sm text-[#56615e]",
} as const;
