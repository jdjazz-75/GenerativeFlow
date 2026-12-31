import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { Button, FOCUS } from "./Button";
import { usePanelKeys } from "./usePanelKeys";

interface ConfirmProps {
  /** What is about to be lost, and what is not. */
  text: string;
  /** The action itself, rather than a mere "yes". */
  action: string;
  blocked?: string | undefined;
  /** Why the last attempt failed. */
  error?: string | undefined;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Question asked beside what it is about, before something is lost. Escape gives up. */
export function Confirm({ text, action, blocked, error, onConfirm, onCancel }: ConfirmProps) {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  usePanelKeys({ onCancel });
  useEffect(() => root.current?.focus(), []); // for the keyboard, without pointing at an answer
  return (
    <div ref={root} role="group" aria-label={text} tabIndex={-1} className={`rounded p-2 ${FOCUS}`}>
      <p>{text}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button primary blocked={blocked} onClick={onConfirm}>
          {action}
        </Button>
        <Button onClick={onCancel}>{t("common.cancel")}</Button>
      </div>
      {error !== undefined && (
        <p role="alert" className="mt-2">
          {error}
        </p>
      )}
    </div>
  );
}
