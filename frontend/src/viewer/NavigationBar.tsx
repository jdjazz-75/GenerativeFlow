import { Hand, Maximize, Rotate3d, ZoomIn } from "lucide-react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { IconButton } from "@/components/Button";

import { usePick } from "./pickStore";
import { useViewer } from "./viewerStore";

const MODES = [
  { mode: "orbit", icon: Rotate3d },
  { mode: "pan", icon: Hand },
  { mode: "zoom", icon: ZoomIn },
] as const;

/** The same gestures with the left button, for a touchpad or a mouse without a middle button. */
export function NavigationBar() {
  const { t } = useTranslation();
  const { controller, mode, setMode } = useViewer();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "F6") {
        event.preventDefault(); // otherwise the browser moves the focus to its address bar
        useViewer.getState().controller?.fit();
      } else if (event.key === "Escape") {
        // One step at a time: leave the navigation mode, then the selection.
        const { mode: current, setMode: change } = useViewer.getState();
        if (current === "select") usePick.getState().clear();
        else {
          change("select");
          event.preventDefault(); // for whoever else listens, such as the choice of a solid
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div
      role="toolbar"
      aria-label={t("viewer.navigation")}
      className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-0.5 rounded-md border border-line bg-surface p-0.5 shadow-sm"
    >
      {MODES.map(({ mode: value, icon }) => (
        <IconButton
          key={value}
          icon={icon}
          label={t(`viewer.${value}`)}
          hint={t(`viewer.hints.${value}`)}
          pressed={mode === value}
          onClick={() => setMode(mode === value ? "select" : value)}
        />
      ))}
      <span className="mx-0.5 w-px bg-line" />
      <IconButton
        icon={Maximize}
        label={t("viewer.fit")}
        hint={t("viewer.hints.fit")}
        onClick={() => controller?.fit()}
      />
    </div>
  );
}
