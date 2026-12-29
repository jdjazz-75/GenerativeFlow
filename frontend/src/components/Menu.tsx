import { Check, type LucideIcon } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";

import { IconButton } from "./Button";

interface MenuProps {
  icon: LucideIcon;
  label: string;
  /** What the options are about. */
  title: string;
  options: { label: string; checked: boolean; onSelect: () => void }[];
}

/** Button that opens a list of options, one of which is chosen. */
export function Menu({ icon, label, title, options }: MenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const items = () => [...(root.current?.querySelectorAll<HTMLElement>("[role=menuitemradio]") ?? [])];

  useEffect(() => {
    if (open) items().find((item) => item.ariaChecked === "true")?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    root.current?.querySelector("button")?.focus();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const all = items();
    const focused = all.indexOf(document.activeElement as HTMLElement);
    const targets: Record<string, number> = {
      ArrowDown: focused + 1,
      ArrowUp: focused - 1,
      Home: 0,
      End: all.length - 1,
    };
    const target = targets[event.key];
    if (event.key === "Escape") close();
    else if (target !== undefined) all.at(target % all.length)?.focus();
    else return;
    event.preventDefault();
    event.stopPropagation(); // Escape would also leave the current tool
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
          onKeyDown={onKeyDown}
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
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-accent"
              onClick={() => {
                onSelect();
                close();
              }}
            >
              <Check size={14} aria-hidden className={checked ? "text-accent" : "invisible"} />
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
