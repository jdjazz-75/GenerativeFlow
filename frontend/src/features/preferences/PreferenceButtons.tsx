import { Moon, Settings, Sun } from "lucide-react";
import { Fragment } from "react";
import { useTranslation } from "react-i18next";

import { FOCUS, IconButton } from "@/components/Button";
import { Menu } from "@/components/Menu";
import { Tooltip } from "@/components/Tooltip";
import { usePreferences } from "@/lib/preferences/preferencesStore";
import { useShownTheme } from "@/lib/preferences/theme";

const LANGUAGES = ["fr", "en"] as const;
const THEMES = ["light", "dark", "system"] as const;

interface SettingsProps {
  onLocation: () => void;
  onMaterials: () => void;
}

/** Language, theme and settings, at the right end of the application bar. */
export function PreferenceButtons(settings: SettingsProps) {
  return (
    <>
      <LanguageButton />
      <ThemeButton />
      <SettingsMenu {...settings} />
    </>
  );
}

function LanguageButton() {
  const { t } = useTranslation();
  const language = usePreferences((state) => state.preferences.language);
  const change = usePreferences((state) => state.change);
  const label = t("preferences.switch_language");
  return (
    <Tooltip text={label}>
      {(help) => (
        <button
          type="button"
          aria-label={label}
          className={`h-8 rounded px-2 text-xs text-muted hover:bg-hover ${FOCUS}`}
          onClick={() => change({ language: language === "fr" ? "en" : "fr" })}
          {...help}
        >
          {LANGUAGES.map((code, index) => (
            <Fragment key={code}>
              {index > 0 && " / "}
              <span className={code === language ? "font-semibold text-ink" : undefined}>{code.toUpperCase()}</span>
            </Fragment>
          ))}
        </button>
      )}
    </Tooltip>
  );
}

function ThemeButton() {
  const { t } = useTranslation();
  const change = usePreferences((state) => state.change);
  const next = useShownTheme() === "light" ? "dark" : "light";
  return (
    <IconButton
      icon={next === "dark" ? Moon : Sun}
      label={t(`preferences.switch_theme.${next}`)}
      onClick={() => change({ theme: next })}
    />
  );
}

function SettingsMenu({ onLocation, onMaterials }: SettingsProps) {
  const { t } = useTranslation();
  const theme = usePreferences((state) => state.preferences.theme);
  const change = usePreferences((state) => state.change);
  const options = THEMES.map((value) => ({
    label: t(`preferences.themes.${value}`),
    checked: value === theme,
    onSelect: () => change({ theme: value }),
  }));
  return (
    <Menu
      icon={Settings}
      label={t("preferences.settings")}
      title={t("preferences.theme")}
      options={options}
      actions={[
        { label: t("materials.open"), onSelect: onMaterials },
        { label: t("projects.location.open"), onSelect: onLocation },
      ]}
    />
  );
}
