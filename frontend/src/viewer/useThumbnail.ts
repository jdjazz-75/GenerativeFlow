import { useThree } from "@react-three/fiber";
import { useEffect } from "react";

import { api } from "@/lib/api/client";
import { useProject } from "@/lib/project/projectStore";

import type { ThemeColors } from "./themeColors";
import { takePicture } from "./thumbnail";
import type { ShownPart } from "./useShownPart";

/** Give the open project the picture of its part when it has none. The home screen can do without. */
export function useThumbnail(part: ShownPart | null, colors: ThemeColors) {
  const renderer = useThree((state) => state.gl);
  // The view may still show the part of the previous project.
  const isMissing = useProject(({ opened }) => opened?.needs_thumbnail === true && opened.part_id === part?.id);
  useEffect(() => {
    if (!part || !isMissing) return;
    const send = async () => {
      const picture = await takePicture(renderer, part.geometry, colors);
      if (picture) await api.saveThumbnail(part.id, picture);
    };
    send().catch(() => undefined); // tried again when the project is opened next
  }, [renderer, part, colors, isMissing]);
}
