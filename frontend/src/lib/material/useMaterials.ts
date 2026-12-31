import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, type MaterialLibrary } from "@/lib/api/client";
import { useRefreshOnFocus } from "@/lib/api/useRefreshOnFocus";
import { useEngine } from "@/lib/engine/engineStore";

/** The library shared by all the projects, or undefined before the first answer. */
export function useMaterials(): { library: MaterialLibrary | undefined; error: Error | null } {
  const instanceId = useEngine((state) => state.instanceId);
  const materials = useQuery({
    queryKey: ["materials", instanceId],
    queryFn: api.listMaterials,
    enabled: instanceId !== null,
    placeholderData: keepPreviousData,
    retry: true,
    retryDelay: 1000,
  });
  useRefreshOnFocus("materials");
  return { library: materials.data, error: materials.failureReason };
}

/** For a request that changes the library. The engine answers with the new one, shown at once. */
export function useLibraryChange<T>(change: (input: T) => Promise<MaterialLibrary>, onDone: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: async (library) => {
      await queryClient.cancelQueries({ queryKey: ["materials"] }); // an older answer may be on its way
      queryClient.setQueryData(["materials", useEngine.getState().instanceId], library);
      onDone();
    },
    // Something else changed the library, such as another tab.
    onError: () => queryClient.invalidateQueries({ queryKey: ["materials"] }),
  });
}
