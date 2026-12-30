import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { api, type ProjectList } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";

/** What the projects folder contains now, or undefined before the first answer. */
export function useProjects(): ProjectList | undefined {
  const instanceId = useEngine((state) => state.instanceId);
  const revision = useEngine((state) => state.projectRevision);
  const queryClient = useQueryClient();
  const projects = useQuery({
    queryKey: ["projects", instanceId, revision],
    queryFn: api.listProjects,
    enabled: instanceId !== null,
    placeholderData: keepPreviousData,
    retry: true,
    retryDelay: 1000,
  });

  useEffect(() => {
    // The user comes back from the Windows explorer, where a project may have been added.
    const onFocus = () => void queryClient.invalidateQueries({ queryKey: ["projects"] });
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [queryClient]);
  return projects.data;
}
