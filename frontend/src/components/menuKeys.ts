import type { KeyboardEvent } from "react";

/** Arrows, Home, End and Escape in an open menu. */
export function handleMenuKey(event: KeyboardEvent, items: readonly HTMLElement[], close: () => void) {
  const focused = items.indexOf(document.activeElement as HTMLElement);
  const targets: Record<string, number> = {
    ArrowDown: focused + 1,
    ArrowUp: focused > 0 ? focused - 1 : items.length - 1,
    Home: 0,
    End: items.length - 1,
  };
  const target = targets[event.key];
  if (event.key === "Escape") close();
  else if (target !== undefined) items[target % items.length]?.focus();
  else return;
  event.preventDefault();
  event.stopPropagation(); // Escape would also leave the current tool, or clear the selection
}
