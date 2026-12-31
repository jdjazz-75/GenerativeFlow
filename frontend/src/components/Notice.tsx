import { CircleAlert, CircleCheck, type LucideIcon, TriangleAlert, X } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { IconButton } from "./Button";

const ICONS: Record<NoticeProps["kind"], LucideIcon> = { error: CircleAlert, warning: TriangleAlert, done: CircleCheck };

interface NoticeProps {
  kind: "error" | "warning" | "done";
  title: string;
  children: ReactNode;
  /** Without it, one of the actions in the notice must be chosen. */
  onClose?: () => void;
}

/** Message laid over the 3D view: what happened, and what to do about it. */
export function Notice({ kind, title, children, onClose }: NoticeProps) {
  const { t } = useTranslation();
  const Icon = ICONS[kind];
  return (
    <div
      role={kind === "done" ? "status" : "alert"}
      className="pointer-events-auto flex max-w-xl items-start gap-2.5 rounded-md border border-line bg-surface p-3 shadow-md select-text"
    >
      <Icon size={18} aria-hidden className="mt-px shrink-0" />
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <div className="mt-0.5">{children}</div>
      </div>
      {onClose && <IconButton compact icon={X} label={t("common.close")} onClick={onClose} />}
    </div>
  );
}
