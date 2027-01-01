import { PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, X } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useRef } from "react";
import { useTranslation } from "react-i18next";

import { PANEL_WIDTH, usePanelLayout } from "@/lib/preferences/preferencesStore";

import { IconButton } from "./Button";

type Side = "left" | "right";

const ICONS = {
  left: { collapse: PanelLeftClose, open: PanelLeftOpen },
  right: { collapse: PanelRightClose, open: PanelRightOpen },
};

interface SidePanelProps {
  side: Side;
  title: string;
  /** For a panel that takes the place of the usual one: it closes, and never collapses. */
  onClose?: () => void;
  /** Stays visible below what scrolls, without taking its place: what is too long must scroll in it. */
  footer?: ReactNode;
  /** What remains of the footer when the panel is collapsed. */
  collapsedFooter?: ReactNode;
  children: ReactNode;
}

/** Panel whose width and collapsed state are kept, one layout per side. */
export function SidePanel({ side, title, onClose, footer, collapsedFooter, children }: SidePanelProps) {
  const { t } = useTranslation();
  const [layout, change] = usePanelLayout(side);
  const collapsed = layout.collapsed && !onClose;
  const toggle = collapsed ? "open" : "collapse";
  return (
    <section
      aria-label={title}
      style={{ width: collapsed ? 32 : layout.width }}
      className={`relative flex shrink-0 flex-col border-line bg-panel ${side === "left" ? "border-r" : "border-l"}`}
    >
      <div
        className={`flex h-8 shrink-0 items-center border-b border-line ${collapsed ? "justify-center" : "justify-between pr-1 pl-3"}`}
      >
        {!collapsed && <h2 className="text-xs font-semibold text-muted">{title}</h2>}
        {onClose ? (
          <IconButton compact icon={X} label={t("common.close")} onClick={onClose} />
        ) : (
          <IconButton
            compact
            icon={ICONS[side][toggle]}
            label={t(`panels.${toggle}`)}
            onClick={() => change({ collapsed: !collapsed })}
          />
        )}
      </div>
      {collapsed ? (
        <>
          <h2 className="mx-auto mt-3 rotate-180 text-xs font-semibold text-muted [writing-mode:vertical-rl]">{title}</h2>
          {collapsedFooter && <div className="mt-auto flex justify-center pb-2">{collapsedFooter}</div>}
        </>
      ) : (
        <>
          <div data-panel-body className="min-h-0 flex-1 overflow-y-auto p-3">
            {children}
          </div>
          {footer && <div className="flex max-h-2/5 shrink-0 flex-col border-t border-line p-3">{footer}</div>}
          <Edge side={side} width={layout.width} onResize={(width) => change({ width })} />
        </>
      )}
    </section>
  );
}

const KEYBOARD_STEP = 10;

/** Edge next to the 3D view, dragged with the mouse or moved with the arrow keys. */
function Edge({ side, width, onResize }: { side: Side; width: number; onResize: (width: number) => void }) {
  const { t } = useTranslation();
  const grabbed = useRef<{ x: number; width: number } | null>(null);
  const { min, max } = PANEL_WIDTH;
  const towardsView = side === "left" ? 1 : -1;
  const resize = (wanted: number) => onResize(Math.round(Math.min(max, Math.max(min, wanted))));

  const onKeyDown = (event: KeyboardEvent) => {
    const widths: Record<string, number> = {
      ArrowRight: width + KEYBOARD_STEP * towardsView,
      ArrowLeft: width - KEYBOARD_STEP * towardsView,
      Home: min,
      End: max,
    };
    const wanted = widths[event.key];
    if (wanted === undefined) return;
    event.preventDefault();
    resize(wanted);
  };
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={t("panels.resize")}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={width}
      tabIndex={0}
      className={`absolute inset-y-0 z-10 w-1.5 cursor-col-resize outline-none hover:bg-accent focus-visible:bg-accent active:bg-accent ${side === "left" ? "-right-1" : "-left-1"}`}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId); // follow the mouse over the 3D view too
        grabbed.current = { x: event.clientX, width };
      }}
      onPointerMove={(event) => {
        if (grabbed.current) resize(grabbed.current.width + (event.clientX - grabbed.current.x) * towardsView);
      }}
      onLostPointerCapture={() => {
        grabbed.current = null;
      }}
    />
  );
}
