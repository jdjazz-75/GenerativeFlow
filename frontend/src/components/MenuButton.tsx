import { ChevronDown } from "lucide-react";
import { useCallback, useRef, useState } from "react";

import { FOCUS } from "./Button";
import { ContextMenu, type MenuAction } from "./ContextMenu";

/** Named button that opens a list of actions below it. */
export function MenuButton({ label, actions }: { label: string; actions: MenuAction[] }) {
  const button = useRef<HTMLButtonElement>(null);
  const [place, setPlace] = useState<{ x: number; y: number } | null>(null);
  /** The menu closes as soon as the mouse is pressed elsewhere, this button included. */
  const justClosed = useRef(false);
  const close = useCallback(() => {
    setPlace(null);
    button.current?.focus({ preventScroll: true });
  }, []);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={place !== null}
        className={`flex items-center gap-1 rounded px-2 py-1 ${place ? "bg-accent-soft text-accent" : "hover:bg-hover"} ${FOCUS}`}
        onPointerDown={() => (justClosed.current = place !== null)}
        onClick={(event) => {
          const { left, bottom } = event.currentTarget.getBoundingClientRect();
          setPlace(justClosed.current ? null : { x: left, y: bottom + 4 });
          justClosed.current = false;
        }}
      >
        {label}
        <ChevronDown size={14} aria-hidden />
      </button>
      {place && <ContextMenu place={place} label={label} actions={actions} onClose={close} />}
    </>
  );
}
