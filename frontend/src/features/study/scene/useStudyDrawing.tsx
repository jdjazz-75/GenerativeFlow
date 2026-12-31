import { useMemo } from "react";

import type { Part, Study } from "@/lib/api/client";
import { withInput } from "@/lib/study/input";
import { allLoads, shownCase, useStudy } from "@/lib/study/model";
import { useStudyStore } from "@/lib/study/studyStore";
import { useSelected } from "@/viewer/pickStore";
import type { Overlay, Tint } from "@/viewer/Viewer";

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
  return useMemo(() => {
    if (!part || !study) return null;
    const shownCaseId = shownCase(study, wantedCaseId).id;
    const isWriting = tool && faces && tool.partId === part.id;
    const written = isWriting ? withInput(study, tool, faces, NEW_ELEMENT, shownCaseId) : study;
    const largest_n = Math.max(0, ...allLoads(written).map(({ force_n }) => force_n));
    const shown = withoutHidden(written, (id) => hidden.has(id) && id !== tool?.id);
    const tints = new Map(
      shown.supports.flatMap((support) => support.faces.map((face): [number, Tint] => [face, "support"])),
    );
    return {
      contentId: part.id,
      tints,
      scene: (
        <StudyScene
          part={part}
          study={shown}
          largest_n={largest_n}
          shownCaseId={shownCaseId}
          writtenId={tool?.id ?? null}
        />
      ),
    };
  }, [part, study, tool, faces, hidden, wantedCaseId]);
}

function withoutHidden(study: Study, isHidden: (id: string) => boolean): Study {
  const visible = <T extends { id: string }>(items: readonly T[]) => items.filter(({ id }) => !isHidden(id));
  return {
    ...study,
    supports: visible(study.supports),
    load_cases: study.load_cases.map((one) => ({ ...one, loads: visible(one.loads) })),
  };
}
