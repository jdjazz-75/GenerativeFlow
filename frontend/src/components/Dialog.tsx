import { type KeyboardEvent, type ReactNode, useId, useLayoutEffect, useRef } from "react";

interface DialogProps {
  title: string;
  /** What Enter does. Left out when a mere key must not be enough. */
  onConfirm?: () => void;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Question that must be answered before going on. The browser keeps the focus inside, and gives it
 * back at the end. Never during a computation: the 3D view would be out of reach.
 */
export function Dialog({ title, onConfirm, onClose, children }: DialogProps) {
  const root = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    const dialog = root.current;
    if (!dialog) return;
    dialog.showModal();
    dialog.focus(); // rather than its first button, which the key that opened it could press
    return () => dialog.close();
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation(); // the panels and the 3D view behind have their own keys
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    } else if (event.key === "Enter" && !event.repeat && !(event.target as Element).closest("button, textarea")) {
      onConfirm?.();
    }
  };
  return (
    <dialog
      ref={root}
      aria-labelledby={titleId}
      tabIndex={-1}
      className="m-auto w-[26rem] max-w-[90vw] rounded-md border border-line bg-surface p-4 text-ink shadow-md outline-none backdrop:bg-black/40"
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        event.preventDefault(); // closed by removing it, so that both never disagree
        onClose();
      }}
    >
      <h2 id={titleId} className="mb-3 text-sm font-semibold wrap-anywhere">
        {title}
      </h2>
      {children}
    </dialog>
  );
}
