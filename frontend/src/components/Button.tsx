import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Tooltip } from "./Tooltip";

export const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-accent";

interface ToolProps {
  icon: LucideIcon;
  label: string;
  hint?: string;
  /** Set for a tool that stays on, such as a navigation mode. */
  pressed?: boolean;
  /** Set for a button that opens a menu. */
  expanded?: boolean;
  /** For a panel title or the status bar. */
  compact?: boolean;
  onClick: () => void;
}

const toolColors = (pressed: boolean | undefined) =>
  pressed ? "bg-accent-soft text-accent" : "text-ink hover:bg-hover";

/** Icon alone. Its name is given by the tooltip and to screen readers. */
export function IconButton({ icon: Icon, label, hint, pressed, expanded, compact = false, onClick }: ToolProps) {
  return (
    <Tooltip text={expanded ? undefined : label} hint={hint}>
      {(help) => (
        <button
          type="button"
          aria-label={label}
          aria-pressed={pressed}
          aria-haspopup={expanded === undefined ? undefined : "menu"}
          aria-expanded={expanded}
          className={`flex ${compact ? "size-6" : "size-8"} items-center justify-center rounded ${toolColors(pressed ?? expanded)} ${FOCUS}`}
          onClick={onClick}
          {...help}
        >
          <Icon size={compact ? 14 : 18} strokeWidth={1.75} aria-hidden />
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
  /** Why the button cannot be used now. It stays visible, greyed, and says so. */
  blocked?: string | undefined;
  /** For the status bar. */
  compact?: boolean;
  onClick: () => void;
}

export function Button({ children, blocked, compact = false, onClick }: ButtonProps) {
  const colors = blocked === undefined ? "hover:bg-hover" : "cursor-not-allowed text-muted opacity-60";
  return (
    <Tooltip text={blocked}>
      {(help) => (
        <button
          type="button"
          aria-disabled={blocked !== undefined}
          className={`rounded border border-line bg-surface ${compact ? "px-2" : "px-3 py-1.5"} ${colors} ${FOCUS}`}
          onClick={blocked === undefined ? onClick : undefined}
          {...help}
        >
          {children}
        </button>
      )}
    </Tooltip>
  );
}
