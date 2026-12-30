import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { SidePanel } from "@/components/SidePanel";
import type { Language } from "@/i18n";
import { api, type SolidCandidate, type SolidChoice } from "@/lib/api/client";
import { describeUnknownError } from "@/lib/api/errors";
import { formatSize, formatVolume } from "@/lib/format";
import { useImports } from "@/lib/model/importStore";
import { useImportBlock } from "@/lib/model/useImportBlock";
import { useHovered, usePick, useSelected } from "@/viewer/pickStore";

/** Asks which solid of the file to import. The list and the 3D view show the same choice. */
export function SolidChoicePanel({ choice }: { choice: SolidChoice }) {
  const { t } = useTranslation();
  const blocked = useImportBlock();
  const queryClient = useQueryClient();
  const [selected] = useSelected(choice.id);
  const solid = selected === undefined ? undefined : choice.solids[selected];
  const giveUp = useMutation({
    mutationFn: api.dropChoice,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["model"] }), // before the next event
  });

  const cancel = () => {
    if (blocked === undefined) giveUp.mutate();
  };
  const confirm = () => {
    if (blocked === undefined && solid) {
      void useImports.getState().run(() => api.chooseSolid(choice.id, solid.index));
    }
  };
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented) return;
    if (event.key === "Escape") cancel();
    // On a button, Enter presses this button.
    else if (event.key === "Enter" && !(event.target as Element).closest("button")) confirm();
  });
  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <SidePanel side="right" title={t("model.choice.title")} onClose={cancel}>
      <p>{t("model.choice.text", { file: choice.file_name, count: choice.solids.length })}</p>
      <div role="radiogroup" aria-label={t("model.choice.title")} className="my-3 space-y-1">
        {choice.solids.map((candidate, row) => (
          <SolidRow key={candidate.index} choiceId={choice.id} solid={candidate} row={row} />
        ))}
      </div>
      <div className="flex gap-2">
        <Button primary blocked={blocked ?? (solid ? undefined : t("model.choice.nothing"))} onClick={confirm}>
          {t("common.ok")}
        </Button>
        <Button blocked={blocked} onClick={cancel}>
          {t("common.cancel")}
        </Button>
      </div>
      {giveUp.error && (
        <p role="alert" className="mt-2">
          {describeUnknownError(t, giveUp.error)}
        </p>
      )}
    </SidePanel>
  );
}

function SolidRow({ choiceId, solid, row }: { choiceId: string; solid: SolidCandidate; row: number }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const line = useRef<HTMLLabelElement>(null);
  const checked = useSelected(choiceId).includes(row);
  const hovered = useHovered(choiceId).includes(row);
  const { hover, select } = usePick.getState();

  useEffect(() => {
    if (checked) line.current?.scrollIntoView({ block: "nearest" }); // chosen in the 3D view
  }, [checked]);
  const colors = checked ? "border-accent bg-accent-soft" : hovered ? "border-line bg-hover" : "border-line bg-surface";
  return (
    <label
      ref={line}
      data-hovered={hovered}
      className={`flex items-start gap-2 rounded border p-2 has-focus-visible:ring-2 has-focus-visible:ring-accent ${colors}`}
      onPointerEnter={() => hover(choiceId, [row])}
      onPointerLeave={() => hover(choiceId, [])}
    >
      <input
        type="radio"
        name="solid"
        checked={checked}
        className="mt-0.5 accent-accent outline-none"
        onChange={() => select(choiceId, [row])}
      />
      <span className="min-w-0">
        <span className="block font-semibold wrap-anywhere">
          {solid.name ?? t("model.choice.unnamed", { number: row + 1 })}
        </span>
        <span className="block text-muted">
          {t("model.size_value", { size: formatSize(solid.size_mm, language) })}
        </span>
        <span className="block text-muted">
          {t("model.volume_value", { volume: formatVolume(solid.volume_mm3, language) })}
        </span>
      </span>
    </label>
  );
}
