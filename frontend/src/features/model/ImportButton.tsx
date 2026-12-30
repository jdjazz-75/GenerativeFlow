import { FileUp } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";

import { ToolButton } from "@/components/Button";
import { STEP_EXTENSIONS } from "@/lib/model/files";
import { useImports } from "@/lib/model/importStore";
import { useImportBlock } from "@/lib/model/useImportBlock";

export function ImportButton() {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const blocked = useImportBlock();
  return (
    <>
      <ToolButton
        icon={FileUp}
        label={t("model.import")}
        hint={blocked ?? t("model.import_hint")}
        blocked={blocked !== undefined}
        onClick={() => input.current?.click()}
      />
      <input
        ref={input}
        type="file"
        hidden
        data-testid="step-file"
        accept={STEP_EXTENSIONS.join()}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = ""; // the same file, exported again, must be accepted
          if (files.length > 0) void useImports.getState().importFiles(files);
        }}
      />
    </>
  );
}
