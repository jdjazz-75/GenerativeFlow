import { Box } from "lucide-react";
import { useTranslation } from "react-i18next";

import { SidePanel } from "@/components/SidePanel";
import { HoleList } from "@/features/model/HoleList";
import { CheckBadge, CheckList } from "@/features/study/CheckList";
import { StudyList } from "@/features/study/StudyList";
import { StudyTree } from "@/features/study/StudyTree";
import { useModel } from "@/lib/model/useModel";

import type { Step } from "./steps";

export function BrowserPanel({ step }: { step: Step }) {
  const { t } = useTranslation();
  const { part, choice } = useModel();
  const isStudy = step === "study" && part !== null;
  return (
    <SidePanel
      side="left"
      title={t("layout.browser")}
      {...(isStudy && { footer: <CheckList part={part} />, collapsedFooter: <CheckBadge /> })}
    >
      {part ? (
        <>
          <p className="flex items-center gap-1.5 font-semibold">
            <Box size={16} aria-hidden className="shrink-0" />
            <span className="min-w-0 wrap-anywhere">{part.file_name}</span>
          </p>
          {isStudy && (
            <div className="mt-4 border-t border-line pt-3">
              <StudyList part={part} />
              <div className="mt-2 border-t border-line pt-2">
                <StudyTree part={part} />
              </div>
            </div>
          )}
          {step === "solve" && (
            <div className="mt-4 border-t border-line pt-3">
              <StudyList part={part} />
            </div>
          )}
          {/* While a solid is being chosen, the 3D view shows something else. */}
          {!choice && step !== "solve" && <HoleList part={part} />}
        </>
      ) : (
        <>
          <p className="font-semibold">{t("browser.empty_title")}</p>
          <p className="mt-1 text-muted">{t("browser.empty_text")}</p>
        </>
      )}
    </SidePanel>
  );
}
