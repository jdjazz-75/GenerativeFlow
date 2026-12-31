import { ChevronDown, ChevronRight, type LucideIcon } from "lucide-react";
import { type KeyboardEvent, type MouseEvent, type ReactNode, useState } from "react";

import { FOCUS, IconButton } from "./Button";

interface TreeGroupProps {
  label: string;
  /** Names of the arrow that opens and closes the group. */
  expand: string;
  collapse: string;
  children: ReactNode;
}

/** Titled list of a tree. It can be closed when it takes too much room. */
export function TreeGroup({ label, expand, collapse, children }: TreeGroupProps) {
  const [open, setOpen] = useState(true);
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <li>
      <div className="flex items-center">
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? collapse : expand}
          className={`shrink-0 rounded p-0.5 hover:bg-hover ${FOCUS}`}
          onClick={() => setOpen(!open)}
        >
          <Chevron size={14} aria-hidden />
        </button>
        <span className="min-w-0 px-1.5 py-1 font-semibold wrap-anywhere">{label}</span>
      </div>
      {open && (
        <ul aria-label={label} className="ml-[18px]">
          {children}
        </ul>
      )}
    </li>
  );
}

interface RowAction {
  icon: LucideIcon;
  label: string;
  blocked?: string | undefined;
  onClick: () => void;
}

interface TreeRowProps {
  icon: LucideIcon;
  /** Colour of the icon, for something that has the same colour in the 3D view. */
  iconColor?: string;
  label: string;
  detail: string;
  /** Left out for a row that only leads somewhere. */
  selected?: boolean;
  /** Not drawn in the 3D view. */
  faded?: boolean;
  actions?: readonly RowAction[];
  onSelect: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onHover?: (isOver: boolean) => void;
  /** The right button was pressed here, in the window. */
  onMenu?: (place: { x: number; y: number }) => void;
}

/** One thing of a tree: click to choose it, double-click to change it. */
export function TreeRow(props: TreeRowProps) {
  const { icon: Icon, iconColor = "text-muted", label, detail, selected, faded = false, actions = [] } = props;
  const { onSelect, onEdit, onDelete, onHover, onMenu } = props;
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Delete" || !onDelete) return;
    event.preventDefault();
    onDelete();
  };
  const onContextMenu = (event: MouseEvent) => {
    event.preventDefault();
    onMenu?.({ x: event.clientX, y: event.clientY });
  };
  return (
    <li
      className={`flex items-center rounded ${selected ? "bg-accent-soft" : "hover:bg-hover"}`}
      onPointerEnter={() => onHover?.(true)}
      onPointerLeave={() => onHover?.(false)}
      onContextMenu={onContextMenu}
    >
      <button
        type="button"
        aria-pressed={selected}
        className={`flex min-w-0 flex-1 items-center gap-1.5 rounded px-1.5 py-1 text-left ${faded ? "opacity-60" : ""} ${FOCUS}`}
        onClick={onSelect}
        onDoubleClick={onEdit}
        onKeyDown={onKeyDown}
      >
        <Icon size={14} aria-hidden className={`shrink-0 ${iconColor}`} />
        {/* The space separates the two texts for a screen reader. */}
        <span className="shrink-0">{label}</span>{" "}
        <span className="min-w-0 truncate text-muted" title={detail}>
          {detail}
        </span>
      </button>
      {actions.map(({ icon, label: name, blocked, onClick }) => (
        <IconButton key={name} compact icon={icon} label={name} blocked={blocked} onClick={onClick} />
      ))}
    </li>
  );
}

/** Said in the place of the rows that are not there yet. */
export const TreeNote = ({ children }: { children: ReactNode }) => (
  <li className="px-1.5 py-1 text-muted">{children}</li>
);
