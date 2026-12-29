import type { ReactNode } from "react";

interface SidePanelProps {
  side: "left" | "right";
  title: string;
  width: number;
  children: ReactNode;
}

export function SidePanel({ side, title, width, children }: SidePanelProps) {
  return (
    <section
      aria-label={title}
      style={{ width }}
      className={`flex shrink-0 flex-col border-line bg-panel ${side === "left" ? "border-r" : "border-l"}`}
    >
      <h2 className="flex h-8 shrink-0 items-center border-b border-line px-3 text-xs font-semibold text-muted">
        {title}
      </h2>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">{children}</div>
    </section>
  );
}
