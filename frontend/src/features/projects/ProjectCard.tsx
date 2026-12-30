import { Box, FolderOpen, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button, FOCUS, IconButton } from "@/components/Button";
import { Tooltip } from "@/components/Tooltip";
import type { Language } from "@/i18n";
import type { ProjectSummary } from "@/lib/api/client";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { formatDateTime } from "@/lib/format";
import { useImports } from "@/lib/model/importStore";
import { useImportBlock } from "@/lib/model/useImportBlock";
import { useProjectActions } from "@/lib/project/actionStore";

/** A project of the home screen: a click opens it. A damaged one says what to do instead. */
export function ProjectCard({ project }: { project: ProjectSummary }) {
  return (
    <li className="relative flex rounded-md border border-line bg-surface">
      {project.state === "ready" ? <ReadyProject project={project} /> : <DamagedProject project={project} />}
    </li>
  );
}

function ReadyProject({ project }: { project: ProjectSummary }) {
  const { t } = useTranslation();
  const blocked = useImportBlock();
  const engineBlock = useEngineBlock();
  const showFolder = useProjectActions((state) => state.showFolder);
  const colors = blocked === undefined ? "hover:bg-hover" : "cursor-not-allowed opacity-60";
  return (
    <>
      <Tooltip wide text={blocked}>
        {(help) => (
          <button
            type="button"
            aria-label={t("projects.open", { name: project.name })}
            aria-disabled={blocked !== undefined}
            className={`flex w-full min-w-0 flex-col rounded-md text-left ${colors} ${FOCUS}`}
            onClick={() => {
              if (blocked === undefined) void useImports.getState().openProject(project.name);
            }}
            {...help}
          >
            <span className="flex h-28 w-full items-center justify-center rounded-t-md border-b border-line bg-panel text-muted">
              <Box size={40} strokeWidth={1} aria-hidden />
            </span>
            <span className="block w-full p-3">
              <Summary project={project} />
              {project.note && <span className="mt-1.5 line-clamp-2 wrap-anywhere">{project.note}</span>}
            </span>
          </button>
        )}
      </Tooltip>
      <div className="absolute top-1.5 right-1.5">
        <IconButton
          compact
          icon={FolderOpen}
          label={t("projects.show_folder")}
          hint={engineBlock}
          onClick={() => {
            if (engineBlock === undefined) void showFolder(project.name);
          }}
        />
      </div>
    </>
  );
}

function DamagedProject({ project }: { project: ProjectSummary }) {
  const { t } = useTranslation();
  const engineBlock = useEngineBlock();
  const showFolder = useProjectActions((state) => state.showFolder);
  if (project.state === "ready") return null;
  return (
    <div className="flex min-w-0 flex-col p-3">
      <span className="flex items-start gap-2">
        <TriangleAlert size={18} aria-hidden className="mt-px shrink-0" />
        <span className="min-w-0">
          <Summary project={project} />
        </span>
      </span>
      <p className="mt-2 select-text">
        {t(`projects.states.${project.state}`)}
        {project.state === "unreadable" && project.has_previous && <> {t("projects.previous")}</>}
      </p>
      <div className="mt-auto pt-3">
        <Button blocked={engineBlock} onClick={() => void showFolder(project.name)}>
          {t("projects.show_folder")}
        </Button>
      </div>
    </div>
  );
}

function Summary({ project }: { project: ProjectSummary }) {
  const { i18n } = useTranslation();
  return (
    <>
      <span className="line-clamp-2 font-semibold wrap-anywhere">{project.name}</span>
      <span className="block text-xs text-muted">
        {formatDateTime(project.modified_at, i18n.language as Language)}
      </span>
    </>
  );
}
