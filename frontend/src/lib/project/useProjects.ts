import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { api, type ProjectList } from "@/lib/api/client";
import { useRefreshOnFocus } from "@/lib/api/useRefreshOnFocus";
import { useEngine } from "@/lib/engine/engineStore";

/** What the projects folder contains now, or undefined before the first answer. */
export function useProjects(): ProjectList | undefined {
  const instanceId = useEngine((state) => state.instanceId);
  const revision = useEngine((state) => state.projectRevision);
  const projects = useQuery({
    queryKey: ["projects", instanceId, revision],
    queryFn: api.listProjects,
    enabled: instanceId !== null,
    placeholderData: keepPreviousData,
    retry: true,
    retryDelay: 1000,
  });
  useRefreshOnFocus("projects"); // where a project may have been added
  return projects.data;
}
