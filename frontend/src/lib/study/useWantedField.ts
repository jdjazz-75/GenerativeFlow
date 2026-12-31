import { type RefObject, useEffect } from "react";

import { type Setting, useStudyStore } from "./studyStore";

/** Give the keyboard to the first field of this part of a panel, when the check list or the browser leads there. */
export function useWantedField(setting: Setting, root: RefObject<HTMLElement | null>) {
  const isWanted = useStudyStore((state) => state.wanted === setting);
  useEffect(() => {
    if (!isWanted) return;
    root.current?.querySelector<HTMLElement>("input, select")?.focus();
    useStudyStore.getState().want(null);
  }, [isWanted, root]);
}
