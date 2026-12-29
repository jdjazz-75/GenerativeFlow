import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Tooltip } from "./Tooltip";

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-accent";

interface ToolProps {
  icon: LucideIcon;
  label: string;
  hint?: string;
  /** Set for a tool that stays on, such as a navigation mode. */
  pressed?: boolean;
  onClick: () => void;
}

const toolColors = (pressed: boolean | undefined) =>
  pressed ? "bg-accent-soft text-accent" : "text-ink hover:bg-hover";

/** Icon alone. Its name is given by the tooltip and to screen readers. */
export function IconButton({ icon: Icon, label, hint, pressed, onClick }: ToolProps) {
  return (
    <Tooltip text={label} hint={hint}>
      {(help) => (
        <button
          type="button"
          aria-label={label}
          aria-pressed={pressed}
          className={`flex size-8 items-center justify-center rounded ${toolColors(pressed)} ${FOCUS}`}
          onClick={onClick}
          {...help}
        >
          <Icon size={18} strokeWidth={1.75} aria-hidden />
        </button>
      )}
    </Tooltip>
  );
}

/** Icon above its label, for the ribbon. */
export function ToolButton({ icon: Icon, label, hint, pressed, onClick }: ToolProps) {
  return (
    <Tooltip text={label} hint={hint}>
      {(help) => (
        <button
          type="button"
          aria-pressed={pressed}
          className={`flex h-12 min-w-16 flex-col items-center justify-center gap-0.5 rounded px-2 ${toolColors(pressed)} ${FOCUS}`}
          onClick={onClick}
          {...help}
        >
          <Icon size={20} strokeWidth={1.5} aria-hidden />
          <span className="text-xs">{label}</span>
        </button>
      )}
    </Tooltip>
  );
}

interface ButtonProps {
  children: ReactNode;
  onClick: () => void;
}

export function Button({ children, onClick }: ButtonProps) {
  return (
    <button
      type="button"
      className={`rounded border border-line bg-surface px-3 py-1.5 hover:bg-hover ${FOCUS}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
