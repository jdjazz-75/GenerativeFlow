import { Redo2, Undo2 } from "lucide-react";
import { useEffect, useEffectEvent } from "react";
import { useTranslation } from "react-i18next";

import { IconButton } from "@/components/Button";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { useProject } from "@/lib/project/projectStore";
import { useStudyStore } from "@/lib/study/studyStore";

const TYPED_IN = "textarea, input:not([type=range], [type=checkbox], [type=radio], [type=file])";

/** Go back over the changes of the study, with the arrows or the keys. Nothing on the home screen. */
export function UndoButtons() {
  const isOpen = useProject((state) => Boolean(state.opened));
  return isOpen ? <OpenProjectUndo /> : null;
}

function OpenProjectUndo() {
  const { t } = useTranslation();
  const canUndo = useProject((state) => state.past.length > 0);
  const canRedo = useProject((state) => state.future.length > 0);
  /** What was being written in a tool is given up first: it was about the study as it is now. */
  const move = (step: "undo" | "redo") => {
    useStudyStore.getState().cancel();
    useProject.getState()[step]();
  };
  const [undo, redo] = [() => move("undo"), () => move("redo")];
  const engineBlock = useEngineBlock();

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!event.ctrlKey || event.altKey) return; // AltGr holds both
    const key = event.key.toLowerCase();
    if (key !== "z" && key !== "y") return;
    if ((event.target as Element).closest(TYPED_IN)) return; // the browser undoes what was typed there
    // Elsewhere, the browser would undo the last text typed on the page, even with nothing to undo here.
    event.preventDefault();
    if (engineBlock !== undefined) return;
    if (key === "y" || event.shiftKey) redo();
    else undo();
  });
  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="flex shrink-0 items-center">
      <IconButton
        icon={Undo2}
        label={t("projects.undo")}
        hint={t("projects.undo_keys")}
        blocked={engineBlock ?? (canUndo ? undefined : t("projects.nothing_to_undo"))}
        onClick={undo}
      />
      <IconButton
        icon={Redo2}
        label={t("projects.redo")}
        hint={t("projects.redo_keys")}
        blocked={engineBlock ?? (canRedo ? undefined : t("projects.nothing_to_redo"))}
        onClick={redo}
      />
    </div>
  );
}
