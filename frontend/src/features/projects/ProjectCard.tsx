import { Box, EllipsisVertical, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button, FOCUS } from "@/components/Button";
import { MenuButton } from "@/components/MenuButton";
import { Tooltip } from "@/components/Tooltip";
import type { Language } from "@/i18n";
import { type ProjectSummary, thumbnailUrl } from "@/lib/api/client";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { formatDateTime } from "@/lib/format";
import { useImports } from "@/lib/model/importStore";
import { useImportBlock } from "@/lib/model/useImportBlock";
import { useProjectActions } from "@/lib/project/actionStore";

import { useProjectCommands } from "./useProjectCommands";

/** A project of the home screen: a click opens it. A damaged one says what to do instead. */
export function ProjectCard({ project }: { project: ProjectSummary }) {
  const { t } = useTranslation();
  const { name, state } = project;
  const { actions, dialog } = useProjectCommands(name, state === "ready");
  return (
    <li className="relative flex rounded-md border border-line bg-surface">
      {state === "ready" ? <ReadyProject project={project} /> : <DamagedProject project={project} />}
      <div className="absolute top-1.5 right-1.5">
        <MenuButton icon={EllipsisVertical} label={t("projects.actions", { name })} actions={actions} />
      </div>
      {dialog}
    </li>
  );
}

function ReadyProject({ project }: { project: ProjectSummary }) {
  const { t } = useTranslation();
  const blocked = useImportBlock();
  const colors = blocked === undefined ? "hover:bg-hover" : "cursor-not-allowed opacity-60";
  return (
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
          <span className="flex h-28 w-full items-center justify-center rounded-t-md border-b border-line bg-panel p-1 text-muted">
            <Thumbnail project={project} />
          </span>
          <span className="block w-full p-3">
            <Summary project={project} />
            {project.note && <span className="mt-1.5 line-clamp-2 wrap-anywhere">{project.note}</span>}
          </span>
        </button>
      )}
    </Tooltip>
  );
}

/** Its part, or an icon that stands for any part. */
function Thumbnail({ project: { name, thumbnail } }: { project: ProjectSummary }) {
  const [unreadable, setUnreadable] = useState<string | null>(null);
  if (thumbnail === null || thumbnail === unreadable) return <Box size={40} strokeWidth={1} aria-hidden />;
  return (
    <img
      src={thumbnailUrl(name, thumbnail)}
      alt="" // the name of the project is next to it
      loading="lazy"
      className="h-full object-contain"
      onError={() => setUnreadable(thumbnail)}
    />
  );
}

function DamagedProject({ project }: { project: ProjectSummary }) {
  const { t } = useTranslation();
  const engineBlock = useEngineBlock();
  const showFolder = useProjectActions((state) => state.showFolder);
  if (project.state === "ready") return null;
  return (
    <div className="flex min-w-0 flex-col p-3">
      <span className="flex items-start gap-2 pr-6">
        <TriangleAlert size={18} aria-hidden className="mt-px shrink-0" />
        <span className="min-w-0">
          <Summary project={project} />
        </span>
      </span>
      <p className="mt-2 select-text">
        {t(`projects.states.${project.state}`)}
        {project.state === "unreadable" && <> {t(project.has_previous ? "projects.previous" : "projects.no_previous")}</>}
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
