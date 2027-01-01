import { FileUp } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";

import { Button, ToolButton } from "@/components/Button";
import { STEP_EXTENSIONS } from "@/lib/model/files";
import { useImports } from "@/lib/model/importStore";
import { useImportBlock } from "@/lib/model/useImportBlock";

/** In the ribbon, or as the main action of the home screen. */
export function ImportButton({ look = "tool" }: { look?: "tool" | "button" }) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const blocked = useImportBlock({ canInterrupt: true });
  const choose = () => input.current?.click();
  return (
    <>
      {look === "tool" ? (
        <ToolButton
          icon={FileUp}
          label={t("model.import")}
          hint={blocked ?? t("model.import_hint")}
          blocked={blocked !== undefined}
          onClick={choose}
        />
      ) : (
        <Button primary blocked={blocked} onClick={choose}>
          <span className="flex items-center gap-1.5">
            <FileUp size={16} aria-hidden />
            {t("model.import")}
          </span>
        </Button>
      )}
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
