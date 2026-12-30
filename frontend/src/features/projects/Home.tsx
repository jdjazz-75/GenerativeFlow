import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { describeError } from "@/lib/api/errors";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { useProjectActions } from "@/lib/project/actionStore";
import { useProjects } from "@/lib/project/useProjects";

import { ProjectCard } from "./ProjectCard";

/** First screen: the projects, from the last modified to the oldest, or how to begin. */
export function Home({ importButton, onLocation }: { importButton: ReactNode; onLocation: () => void }) {
  const { t } = useTranslation();
  const list = useProjects();
  const showFolder = useProjectActions((state) => state.showFolder);
  const engineBlock = useEngineBlock();
  if (!list) return null; // for a moment, or while the banner says that the engine is stopped

  const folderButton = (
    <Button blocked={engineBlock} onClick={() => void showFolder(null)}>
      {t("projects.show_all")}
    </Button>
  );
  const isFirstTime = list.projects.length === 0 && !list.problem;
  return (
    <div className="mx-auto max-w-6xl p-6">
      <div className="flex items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">{t("projects.title")}</h2>
        {folderButton}
        {!isFirstTime && importButton}
      </div>
      {list.problem && (
        <div className="mt-6 max-w-2xl">
          <p role="alert" className="mb-3 break-words">
            {describeError(t, list.problem, { folder: list.folder })}
          </p>
          <Button onClick={onLocation}>{t("projects.location.open")}</Button>
        </div>
      )}
      {isFirstTime && (
        <div className="mx-auto mt-24 flex max-w-md flex-col items-center gap-4 text-center">
          <p className="text-base font-semibold">{t("projects.none")}</p>
          <p className="text-muted">{t("projects.none_text")}</p>
          {importButton}
        </div>
      )}
      <ul className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4">
        {list.projects.map((project) => (
          <ProjectCard key={project.name} project={project} />
        ))}
      </ul>
    </div>
  );
}
