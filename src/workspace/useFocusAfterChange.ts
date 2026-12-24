import { useEffect, useRef, type RefObject } from "react";

/* Focuses `ref` once `list` has re-rendered, not right away: a select
 * focused in the click handler still shows the removed item, and a
 * screen reader reads that name out. Call the returned function just
 * before reporting the change. */
export const useFocusAfterChange = (
  ref: RefObject<HTMLElement | null>,
  list: readonly unknown[],
): (() => void) => {
  const pending = useRef(false);

  useEffect(() => {
    if (!pending.current) return;
    pending.current = false;
    ref.current?.focus();
  }, [list, ref]);

  return () => {
    pending.current = true;
  };
};
