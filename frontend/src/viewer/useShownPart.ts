import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";

import { api, ApiError, type Hole, type Part, type SolidChoice } from "@/lib/api/client";
import { useModel } from "@/lib/model/useModel";

import { PartGeometry } from "./partGeometry";
import { probe } from "./probe";

export interface ShownPart {
  id: string;
  origin: [number, number, number];
  geometry: PartGeometry;
  /** Whose faces are designated together. */
  holes: readonly Hole[];
  /** Several solids, one of which must be chosen. */
  isChoice: boolean;
}

async function load(content: Part | SolidChoice) {
  return { content, buffer: await api.loadMesh(content.id) };
}

/** What the 3D view shows. The previous content stays until the mesh of the next one is there. */
export function useShownPart(): ShownPart | null {
  const { part, choice } = useModel();
  const content = choice ?? part;
  const mesh = useQuery({
    queryKey: ["mesh", content?.id],
    queryFn: () => (content ? load(content) : null),
    enabled: content !== null,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    gcTime: 0, // tens of megabytes, that the browser keeps on the disk anyway
    structuralSharing: false,
    retry: (_, error) => error instanceof ApiError && error.code === "engine_unreachable",
    retryDelay: 1000,
  });
  const loaded = content ? mesh.data : null;

  const shown = useMemo(() => {
    if (!loaded) return null;
    const { content, buffer } = loaded;
    const isChoice = "solids" in content;
    const pieces = isChoice ? content.solids : content.faces;
    const geometry = new PartGeometry(
      buffer,
      pieces.map((piece) => piece.mesh),
    );
    return { id: content.id, origin: content.origin_mm, geometry, isChoice, holes: isChoice ? [] : content.holes };
  }, [loaded]);

  useEffect(() => {
    if (!shown) return;
    const { id: contentId, geometry, origin } = shown;
    const forget = probe({ contentId, surface: geometry.surface, origin });
    return () => {
      forget();
      geometry.dispose();
    };
  }, [shown]);
  return shown;
}
