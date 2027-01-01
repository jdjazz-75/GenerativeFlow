import { useEffect, useEffectEvent, useRef } from "react";

interface PanelKeys {
  /** For a question where nothing should be accepted by a mere Enter, leave it out. */
  onConfirm?: () => void;
  onCancel: () => void;
}

/** Enter accepts what the panel asks, and Escape gives up, wherever the focus is. */
export function usePanelKeys({ onConfirm, onCancel }: PanelKeys) {
  // What was pressed with the mouse keeps the focus, but nobody expects Enter to press it again.
  const isFocusFromMouse = useRef(true);
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Tab") isFocusFromMouse.current = false;
    // A key still held down comes from what opened the panel.
    if (event.defaultPrevented || event.repeat) return;
    if (event.key === "Escape") onCancel();
    if (event.key !== "Enter" || !onConfirm) return;
    // There, Enter opens the list, starts a new line or presses the button.
    const isKept = isFocusFromMouse.current ? "select, textarea" : "select, textarea, button";
    if ((event.target as Element).closest(isKept)) return;
    event.preventDefault();
    onConfirm();
  });
  useEffect(() => {
    const onPointerDown = () => {
      isFocusFromMouse.current = true;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);
}
