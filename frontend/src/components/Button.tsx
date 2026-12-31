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

const BLOCKED = "cursor-not-allowed text-muted opacity-60";

const toolColors = (pressed: boolean | undefined) =>
  pressed ? "bg-accent-soft text-accent" : "text-ink hover:bg-hover";

interface IconButtonProps extends ToolProps {
  /** Why the button cannot be used now. It stays visible, greyed, and says so. */
  blocked?: string | undefined;
}

/** Icon alone. Its name is given by the tooltip and to screen readers. */
export function IconButton(props: IconButtonProps) {
  const { icon: Icon, label, hint, pressed, expanded, compact = false, blocked, onClick } = props;
  const colors = blocked === undefined ? toolColors(pressed ?? expanded) : BLOCKED;
  return (
    <Tooltip text={expanded ? undefined : label} hint={blocked ?? hint}>
      {(help) => (
        <button
          type="button"
          aria-label={label}
          aria-pressed={pressed}
          aria-haspopup={expanded === undefined ? undefined : "menu"}
          aria-expanded={expanded}
          aria-disabled={blocked !== undefined}
          className={`flex ${compact ? "size-6" : "size-8"} items-center justify-center rounded ${colors} ${FOCUS}`}
          onClick={blocked === undefined ? onClick : undefined}
          {...help}
        >
          <Icon size={compact ? 14 : 18} strokeWidth={1.75} aria-hidden />
        </button>
      )}
    </Tooltip>
  );
}

interface RibbonToolProps extends Omit<ToolProps, "expanded" | "compact"> {
  /** The hint then says why the tool cannot be used now. */
  blocked?: boolean;
}

/** Icon above its label, for the ribbon. */
export function ToolButton({ icon: Icon, label, hint, pressed, blocked = false, onClick }: RibbonToolProps) {
  return (
    <Tooltip text={label} hint={hint}>
      {(help) => (
        <button
          type="button"
          aria-pressed={pressed}
          aria-disabled={blocked}
          className={`flex h-12 min-w-16 flex-col items-center justify-center gap-0.5 rounded px-2 ${blocked ? BLOCKED : toolColors(pressed)} ${FOCUS}`}
          onClick={blocked ? undefined : onClick}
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
  /** The expected answer, where there are several buttons. */
  primary?: boolean;
  /** For the status bar. */
  compact?: boolean;
  onClick: () => void;
}

export function Button({ children, blocked, primary = false, compact = false, onClick }: ButtonProps) {
  const usable = primary ? "border-accent bg-accent text-white hover:brightness-110" : "border-line bg-surface hover:bg-hover";
  const colors = blocked === undefined ? usable : `border-line bg-surface ${BLOCKED}`;
  return (
    <Tooltip text={blocked}>
      {(help) => (
        <button
          type="button"
          aria-disabled={blocked !== undefined}
          className={`rounded border ${compact ? "px-2" : "px-3 py-1.5"} ${colors} ${FOCUS}`}
          onClick={blocked === undefined ? onClick : undefined}
          {...help}
        >
          {children}
        </button>
      )}
    </Tooltip>
  );
}
