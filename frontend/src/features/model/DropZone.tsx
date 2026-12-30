import { FileUp } from "lucide-react";
import { type DragEvent, type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { useImports } from "@/lib/model/importStore";

const holdsFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");

/** Imports the file dropped on its content. */
export function DropZone({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [over, setOver] = useState(false);

  useEffect(() => {
    // A file dropped next to the view would replace the application in the browser.
    const refuse = (event: globalThis.DragEvent) => {
      if (event.defaultPrevented) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "none";
    };
    window.addEventListener("dragover", refuse);
    window.addEventListener("drop", refuse);
    return () => {
      window.removeEventListener("dragover", refuse);
      window.removeEventListener("drop", refuse);
    };
  }, []);

  return (
    <div
      className="relative h-full"
      onDragOver={(event) => {
        if (!holdsFiles(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(event) => {
        setOver(false);
        if (!holdsFiles(event)) return;
        event.preventDefault();
        void useImports.getState().importFiles(event.dataTransfer.files);
      }}
    >
      {children}
      {over && (
        <div className="pointer-events-none absolute inset-2 flex items-center justify-center rounded-md border-2 border-dashed border-accent">
          <p className="flex items-center gap-2 rounded-md bg-surface px-4 py-2 font-semibold shadow-md">
            <FileUp size={18} aria-hidden />
            {t("model.drop")}
          </p>
        </div>
      )}
    </div>
  );
}
