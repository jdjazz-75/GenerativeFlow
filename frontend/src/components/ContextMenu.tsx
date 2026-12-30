import { useEffect, useLayoutEffect, useRef } from "react";

import { handleMenuKey } from "./menuKeys";

export interface MenuAction {
  label: string;
  /** Why the action cannot be used now. It stays visible, greyed, and says so. */
  blocked?: string;
  onSelect: () => void;
}

interface ContextMenuProps {
  /** Where the mouse was, in the window. */
  place: { x: number; y: number };
  label: string;
  actions: MenuAction[];
  onClose: () => void;
}

const GAP = 6;

/** What can be done with the thing under the mouse. Opened by the right button. */
export function ContextMenu({ place, label, actions, onClose }: ContextMenuProps) {
  const root = useRef<HTMLDivElement>(null);
  const items = () => [...(root.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];

  useLayoutEffect(() => {
    if (!root.current) return;
    const { width, height } = root.current.getBoundingClientRect();
    const left = Math.max(GAP, Math.min(place.x, window.innerWidth - width - GAP));
    const top = place.y + height + GAP > window.innerHeight ? place.y - height : place.y;
    root.current.style.transform = `translate(${left}px, ${Math.max(GAP, top)}px)`;
    root.current.focus({ preventScroll: true }); // for the keyboard, without highlighting an action
  }, [place]);

  useEffect(() => {
    // Moving the 3D view does not take the focus away from the menu.
    const onElsewhere = (event: Event) => !root.current?.contains(event.target as Node) && onClose();
    const options = { capture: true, passive: true };
    window.addEventListener("pointerdown", onElsewhere, options);
    window.addEventListener("wheel", onElsewhere, options);
    return () => {
      window.removeEventListener("pointerdown", onElsewhere, options);
      window.removeEventListener("wheel", onElsewhere, options);
    };
  }, [onClose]);

  return (
    <div
      ref={root}
      role="menu"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={(event) => handleMenuKey(event, items(), onClose)}
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && onClose()}
      onContextMenu={(event) => event.preventDefault()}
      className="fixed top-0 left-0 z-40 w-72 rounded-md border border-line bg-surface p-1 shadow-md outline-none"
    >
      {actions.map(({ label: name, blocked, onSelect }) => (
        <button
          key={name}
          type="button"
          role="menuitem"
          aria-disabled={blocked !== undefined}
          tabIndex={-1}
          className={`block w-full rounded px-2 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent ${blocked === undefined ? "hover:bg-hover" : "cursor-not-allowed text-muted"}`}
          onClick={() => {
            if (blocked !== undefined) return;
            onSelect();
            onClose();
          }}
        >
          <span className={blocked === undefined ? undefined : "opacity-60"}>{name}</span>
          {blocked !== undefined && <span className="block text-xs">{blocked}</span>}
        </button>
      ))}
    </div>
  );
}
