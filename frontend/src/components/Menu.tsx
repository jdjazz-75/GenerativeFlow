import { Check, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { IconButton } from "./Button";
import { handleMenuKey } from "./menuKeys";

interface MenuProps {
  icon: LucideIcon;
  label: string;
  /** What the options are about. */
  title: string;
  options: { label: string; checked: boolean; onSelect: () => void }[];
  /** What else can be done, below the options. */
  actions?: { label: string; onSelect: () => void }[];
}

const ITEM =
  "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left whitespace-nowrap outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-accent";

/** Button that opens a list of options, one of which is chosen. */
export function Menu({ icon, label, title, options, actions = [] }: MenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const items = () => [...(root.current?.querySelectorAll<HTMLElement>("[role^=menuitem]") ?? [])];

  useEffect(() => {
    if (open) items().find((item) => item.ariaChecked === "true")?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    root.current?.querySelector("button")?.focus();
  };

  return (
    <div
      ref={root}
      className="relative"
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}
    >
      <IconButton icon={icon} label={label} expanded={open} onClick={() => setOpen(!open)} />
      {open && (
        <div
          role="menu"
          aria-labelledby={titleId}
          tabIndex={-1}
          onKeyDown={(event) => handleMenuKey(event, items(), close)}
          className="absolute top-full right-0 z-40 mt-1 min-w-44 rounded-md border border-line bg-surface p-1 shadow-md outline-none"
        >
          <div id={titleId} className="px-2 py-1 text-xs font-semibold text-muted">
            {title}
          </div>
          {options.map(({ label: name, checked, onSelect }) => (
            <button
              key={name}
              type="button"
              role="menuitemradio"
              aria-checked={checked}
              tabIndex={-1}
              className={ITEM}
              onClick={() => {
                onSelect();
                close();
              }}
            >
              <Check size={14} aria-hidden className={checked ? "text-accent" : "invisible"} />
              {name}
            </button>
          ))}
          {actions.length > 0 && <div role="separator" className="my-1 border-t border-line" />}
          {actions.map(({ label: name, onSelect }) => (
            <button
              key={name}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={ITEM}
              onClick={() => {
                close();
                onSelect();
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
