import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

export const SPLASH_MS = 5000;

/**
 * Image shown when the application starts, while the interface gets ready behind it. A click or a
 * key closes it at once.
 */
export function Splash() {
  const { t } = useTranslation();
  const [state, setState] = useState<"loading" | "shown" | "leaving" | "closed">("loading");

  useEffect(() => {
    if (state !== "shown") return;
    const timer = setTimeout(() => setState("leaving"), SPLASH_MS);
    return () => clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    const leave = () => setState((previous) => (previous === "closed" ? previous : "leaving"));
    window.addEventListener("keydown", leave);
    return () => window.removeEventListener("keydown", leave);
  }, []);

  if (state === "closed") return null;
  return (
    <div
      className={`fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-8 transition-opacity duration-300 ${state === "leaving" ? "pointer-events-none opacity-0" : ""}`}
      onPointerDown={() => setState("leaving")}
      onTransitionEnd={() => setState("closed")}
    >
      <img
        src="/splash.webp"
        alt={t("common.picture")}
        width={1671}
        height={941}
        draggable={false}
        className="h-auto max-h-full w-240 max-w-full rounded-lg object-contain shadow-2xl"
        onLoad={() => setState((previous) => (previous === "loading" ? "shown" : previous))}
        onError={() => setState("closed")}
      />
    </div>
  );
}
