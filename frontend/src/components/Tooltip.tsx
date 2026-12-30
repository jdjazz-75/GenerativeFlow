import { type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface TooltipProps {
  /** Without text, nothing is shown. */
  text: string | undefined;
  /** Second line, for a shortcut or a reason. */
  hint?: string | undefined;
  /** For an element that takes all the width it is given. */
  wide?: boolean;
  children: (props: { "aria-describedby": string | undefined }) => ReactNode;
}

const GAP = 6;

/** Short help shown on hover and on keyboard focus. */
export function Tooltip({ text, hint, wide = false, children }: TooltipProps) {
  const id = useId();
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const visible = open && text !== undefined;
  return (
    <span
      ref={anchor}
      className={wide ? "flex w-full" : "inline-flex"}
      onPointerEnter={() => setOpen(true)}
      onPointerLeave={() => setOpen(false)}
      onPointerDown={() => setOpen(false)}
      onFocus={(event) => setOpen(event.target.matches(":focus-visible"))}
      onBlur={() => setOpen(false)}
    >
      {children({ "aria-describedby": visible ? id : undefined })}
      {visible && createPortal(<Bubble id={id} anchor={anchor} text={text} hint={hint} />, document.body)}
    </span>
  );
}

interface BubbleProps extends Omit<TooltipProps, "children" | "wide"> {
  id: string;
  anchor: React.RefObject<HTMLSpanElement | null>;
}

function Bubble({ id, anchor, text, hint }: BubbleProps) {
  const bubble = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const around = anchor.current?.getBoundingClientRect();
    const own = bubble.current?.getBoundingClientRect();
    if (!around || !own || !bubble.current) return;
    const centered = around.left + around.width / 2 - own.width / 2;
    const left = Math.max(GAP, Math.min(centered, window.innerWidth - own.width - GAP));
    const below = around.bottom + GAP;
    const top = below + own.height > window.innerHeight ? around.top - own.height - GAP : below;
    bubble.current.style.transform = `translate(${left}px, ${top}px)`;
  });
  return (
    <div
      ref={bubble}
      id={id}
      role="tooltip"
      className="pointer-events-none fixed top-0 left-0 z-50 max-w-72 rounded bg-ink px-2 py-1 text-xs text-surface shadow-md"
    >
      <div className="font-semibold">{text}</div>
      {hint && <div className="opacity-85">{hint}</div>}
    </div>
  );
}
