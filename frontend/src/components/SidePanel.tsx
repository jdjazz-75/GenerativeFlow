import type { ReactNode } from "react";

interface SidePanelProps {
  side: "left" | "right";
  title: string;
  width: number;
  /** Buttons at the right end of the title. */
  actions?: ReactNode;
  children: ReactNode;
}

export function SidePanel({ side, title, width, actions, children }: SidePanelProps) {
  return (
    <section
      aria-label={title}
      style={{ width }}
      className={`flex shrink-0 flex-col border-line bg-panel ${side === "left" ? "border-r" : "border-l"}`}
    >
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-line pr-1 pl-3">
        <h2 className="text-xs font-semibold text-muted">{title}</h2>
        {actions}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">{children}</div>
    </section>
  );
}
