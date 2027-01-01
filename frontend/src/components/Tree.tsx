import { ChevronDown, ChevronRight, type LucideIcon } from "lucide-react";
import { type KeyboardEvent, type MouseEvent, type ReactNode, useState } from "react";

import { FOCUS, IconButton } from "./Button";

interface TreeGroupProps {
  label: string;
  /** Names of the arrow that opens and closes the group. */
  expand: string;
  collapse: string;
  /** For a title that can be chosen and changed, like a row. */
  row?: TreeRowProps;
  children: ReactNode;
}

/** Titled list of a tree. It can be closed when it takes too much room. */
export function TreeGroup({ label, expand, collapse, row, children }: TreeGroupProps) {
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
        {row ? <RowLine {...row} /> : <span className="min-w-0 px-1.5 py-1 font-semibold wrap-anywhere">{label}</span>}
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
  detail?: string | undefined;
  /** Says more than a short detail. The whole detail by default. */
  hint?: string | undefined;
  /** Left out for a row that only leads somewhere. */
  selected?: boolean;
  /** The one that is shown, among several. */
  isCurrent?: boolean;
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
export const TreeRow = (props: TreeRowProps) => (
  <li className="flex">
    <RowLine {...props} />
  </li>
);

function RowLine(props: TreeRowProps) {
  const { icon: Icon, iconColor = "text-muted", label, detail, hint = detail, selected, isCurrent = false } = props;
  const { faded = false, actions = [], onSelect, onEdit, onDelete, onHover, onMenu } = props;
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
    <div
      className={`flex min-w-0 flex-1 items-center rounded ${selected ? "bg-accent-soft" : "hover:bg-hover"}`}
      onPointerEnter={() => onHover?.(true)}
      onPointerLeave={() => onHover?.(false)}
      onContextMenu={onContextMenu}
    >
      <button
        type="button"
        aria-pressed={selected}
        aria-current={isCurrent || undefined}
        className={`flex min-w-0 flex-1 items-center gap-1 rounded py-1 pr-0.5 pl-1.5 text-left ${faded ? "opacity-60" : ""} ${FOCUS}`}
        onClick={onSelect}
        onDoubleClick={onEdit}
        onKeyDown={onKeyDown}
      >
        <Icon size={14} aria-hidden className={`shrink-0 ${iconColor}`} />
        <span className={`min-w-0 truncate ${isCurrent ? "font-semibold" : ""}`} title={label}>
          {label}
        </span>
        {/* The space separates the two texts for a screen reader. The detail is the first to be cut. */}
        {detail && " "}
        {detail && (
          <span className="ml-1 min-w-0 shrink-[9999] truncate text-muted" title={hint}>
            {detail}
          </span>
        )}
      </button>
      {actions.map(({ icon, label: name, blocked, onClick }) => (
        <IconButton key={name} compact icon={icon} label={name} blocked={blocked} onClick={onClick} />
      ))}
    </div>
  );
}

/** Said in the place of the rows that are not there yet. */
export const TreeNote = ({ children }: { children: ReactNode }) => (
  <li className="px-1.5 py-1 text-muted">{children}</li>
);
