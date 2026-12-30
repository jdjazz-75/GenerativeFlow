import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { IconButton } from "./Button";

interface SectionProps {
  title: string;
  /** For the settings of a tool. */
  onClose?: () => void;
  children: ReactNode;
}

/** Titled part of a panel, separated from what comes before. */
export function Section({ title, onClose, children }: SectionProps) {
  const { t } = useTranslation();
  return (
    <section className="mt-4 border-t border-line pt-3">
      <div className="mb-1.5 flex items-center justify-between">
        <h3 className="font-semibold">{title}</h3>
        {onClose && <IconButton compact icon={X} label={t("common.close")} onClick={onClose} />}
      </div>
      {children}
    </section>
  );
}
