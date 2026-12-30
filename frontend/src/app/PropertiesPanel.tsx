import { useTranslation } from "react-i18next";

import { Section } from "@/components/Section";
import { SidePanel } from "@/components/SidePanel";
import { PartInfo } from "@/features/model/PartInfo";
import { SectionPanel } from "@/features/model/SectionPanel";
import { SelectionInfo } from "@/features/model/SelectionInfo";
import { NoteField } from "@/features/projects/NoteField";
import { useModel } from "@/lib/model/useModel";

export function PropertiesPanel() {
  const { t } = useTranslation();
  const { part } = useModel();
  return (
    <SidePanel side="right" title={t("layout.properties")}>
      {part ? (
        <>
          <PartInfo part={part} />
          <SectionPanel part={part} />
          <Section title={t("model.selection.title")}>
            <SelectionInfo part={part} />
          </Section>
          <NoteField />
        </>
      ) : (
        <p className="text-muted">{t("properties.empty_text")}</p>
      )}
    </SidePanel>
  );
}
