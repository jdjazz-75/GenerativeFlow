import { useEffect, useEffectEvent } from "react";

interface PanelKeys {
  /** For a question where nothing should be accepted by a mere Enter, leave it out. */
  onConfirm?: () => void;
  onCancel: () => void;
}

/** Enter accepts what the panel asks, and Escape gives up, wherever the focus is. */
export function usePanelKeys({ onConfirm, onCancel }: PanelKeys) {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    // A key still held down comes from what opened the panel.
    if (event.defaultPrevented || event.repeat) return;
    if (event.key === "Escape") onCancel();
    // There, Enter presses the button, opens the list or starts a new line.
    else if (event.key === "Enter" && !(event.target as Element).closest("button, select, textarea")) onConfirm?.();
  });
  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
