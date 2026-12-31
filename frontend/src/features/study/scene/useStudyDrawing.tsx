import { useMemo } from "react";

import type { Part, Study } from "@/lib/api/client";
import { withInput } from "@/lib/study/input";
import { allLoads, shownCase, useStudy } from "@/lib/study/model";
import { useStudyStore } from "@/lib/study/studyStore";
import { usePreservedMesh } from "@/lib/study/usePreservedMesh";
import { useSelected } from "@/viewer/pickStore";
import type { Overlay, Tint } from "@/viewer/Viewer";

import { ObstacleHandles } from "./ObstacleHandles";
import { PreservedMatter } from "./PreservedMatter";
import { StudyScene } from "./StudyScene";

/** Identifier of the element that is being written. */
const NEW_ELEMENT = "new";

/** What the 3D view adds to the part. Null outside the step of the study. */
export function useStudyDrawing(part: Part | null): Overlay | null {
  const study = useStudy();
  const tool = useStudyStore((state) => state.tool);
  const hidden = useStudyStore((state) => state.hidden);
  const wantedCaseId = useStudyStore((state) => state.shownCaseId);
  const selected = useSelected(part?.id ?? "");
  const faces = tool && tool.kind !== "load_case" ? selected : null; // otherwise, a mere selection would draw everything again
  const drawn = useMemo(() => {
    if (!part || !study) return null;
    const shownCaseId = shownCase(study, wantedCaseId).id;
    const isWriting = tool && faces && tool.part.id === part.id;
    const written = isWriting
      ? withInput(study, tool, { part, faces, newElementId: NEW_ELEMENT, caseId: shownCaseId })
      : study;
    const largest_n = Math.max(0, ...allLoads(written).map(({ force_n }) => force_n));
    const shown = withoutHidden(written, (id) => hidden.has(id) && id !== tool?.id);
    return { shown, largest_n, shownCaseId };
  }, [part, study, tool, faces, hidden, wantedCaseId]);
  const matter = usePreservedMesh(part, drawn?.shown ?? null);
  const supports = drawn?.shown.supports;
  // Apart from the rest: with other tints, the part is painted again.
  const tints = useMemo(
    () => new Map(supports?.flatMap((support) => support.faces.map((face): [number, Tint] => [face, "support"]))),
    [supports],
  );
  // Null when no tool is open: nothing has this identifier.
  const writtenId = tool ? (tool.id ?? NEW_ELEMENT) : null;
  return useMemo(() => {
    if (!part || !drawn) return null;
    const { shown, largest_n, shownCaseId } = drawn;
    const obstacle = tool?.kind === "obstacle" && shown.obstacles.find(({ id }) => id === writtenId);
    return {
      contentId: part.id,
      tints,
      scene: (
        <>
          {matter && <PreservedMatter part={part} surface={matter} />}
          <StudyScene
            part={part}
            study={shown}
            largest_n={largest_n}
            shownCaseId={shownCaseId}
            writtenId={writtenId}
          />
          {obstacle && <ObstacleHandles key={tool.opening} part={part} input={tool} obstacle={obstacle} />}
        </>
      ),
    };
  }, [part, drawn, tints, matter, writtenId, tool]);
}

/** Lists with nothing to hide stay the same ones: what is drawn from them is not drawn again. */
function withoutHidden(study: Study, isHidden: (id: string) => boolean): Study {
  const visible = <T extends { id: string }>(items: T[]) =>
    items.some(({ id }) => isHidden(id)) ? items.filter(({ id }) => !isHidden(id)) : items;
  return {
    ...study,
    supports: visible(study.supports),
    load_cases: study.load_cases.map((one) => ({ ...one, loads: visible(one.loads) })),
    preserved: visible(study.preserved),
    obstacles: visible(study.obstacles),
  };
}
