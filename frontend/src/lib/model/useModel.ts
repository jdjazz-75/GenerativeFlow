import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { api, type ModelState } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";

const EMPTY: ModelState = { part: null, choice: null };

/** The imported part, the same in every tab. It stays visible while the engine is stopped. */
export function useModel(): ModelState {
  const instanceId = useEngine((state) => state.instanceId);
  const revision = useEngine((state) => state.modelRevision);
  const model = useQuery({
    queryKey: ["model", instanceId, revision],
    queryFn: api.readModel,
    enabled: instanceId !== null,
    placeholderData: keepPreviousData,
    staleTime: Infinity, // the event stream says when to read it again
    retry: true, // the engine may stop between its event and this request
    retryDelay: 1000,
  });
  return model.data ?? EMPTY;
}
