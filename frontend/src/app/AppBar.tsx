import { useTranslation } from "react-i18next";

export function AppBar() {
  const { t } = useTranslation();
  return (
    <section
      aria-label={t("layout.app_bar")}
      className="flex h-10 shrink-0 items-center gap-2 border-b border-line bg-surface px-3"
    >
      <img src="/icon.svg" alt="" className="size-5" />
      <h1 className="text-sm font-semibold">GenerativeFlow</h1>
    </section>
  );
}
