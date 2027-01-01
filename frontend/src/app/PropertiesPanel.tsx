import { useTranslation } from "react-i18next";

import { Section } from "@/components/Section";
import { SidePanel } from "@/components/SidePanel";
import { StudyMaterial } from "@/features/materials/StudyMaterial";
import { PartInfo } from "@/features/model/PartInfo";
import { SectionPanel } from "@/features/model/SectionPanel";
import { SelectionInfo } from "@/features/model/SelectionInfo";
import { NoteField } from "@/features/projects/NoteField";
import { TargetMass } from "@/features/study/TargetMass";
import { ToolPanel } from "@/features/study/ToolPanel";
import { useStudyActions } from "@/features/study/useStudyActions";
import type { Part } from "@/lib/api/client";
import { useModel } from "@/lib/model/useModel";
import { useStudy } from "@/lib/study/model";
import { useStudyStore } from "@/lib/study/studyStore";

import type { Step } from "./steps";

interface PropertiesPanelProps {
  step: Step;
  onMaterials: () => void;
}

/** What the current step can change, or the tool that is open. */
export function PropertiesPanel({ step, onMaterials }: PropertiesPanelProps) {
  const { t } = useTranslation();
  const { part } = useModel();
  const isToolOpen = useStudyStore((state) => state.tool !== null);
  if (part && step === "study" && isToolOpen) return <ToolPanel part={part} />;
  return (
    <SidePanel side="right" title={t("layout.properties")}>
      {!part ? (
        <p className="text-muted">{t("properties.empty_text")}</p>
      ) : step === "study" ? (
        <StudyProperties part={part} onMaterials={onMaterials} />
      ) : (
        <>
          <PartInfo part={part} />
          <SectionPanel part={part} />
          <Section title={t("model.selection.title")}>
            <SelectionInfo part={part} />
          </Section>
          <NoteField />
        </>
      )}
    </SidePanel>
  );
}

function StudyProperties({ part, onMaterials }: { part: Part; onMaterials: () => void }) {
  const { t } = useTranslation();
  const actions = useStudyActions(part);
  return (
    <div className="[&>section:first-child]:mt-0 [&>section:first-child]:border-t-0 [&>section:first-child]:pt-0">
      <Section title={t("model.selection.title")}>
        <SelectionInfo part={part} stepActions={actions} />
      </Section>
      <SectionPanel part={part} />
      <TargetMass key={useStudy()?.id} part={part} /* what is being written is about one study */ />
      <StudyMaterial onLibrary={onMaterials} />
    </div>
  );
}
