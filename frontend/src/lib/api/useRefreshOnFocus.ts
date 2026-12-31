import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

/** Read again when the user comes back to this window, from the explorer or from another tab. */
export function useRefreshOnFocus(query: string) {
  const queryClient = useQueryClient();
  useEffect(() => {
    const onFocus = () => void queryClient.invalidateQueries({ queryKey: [query] });
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [query, queryClient]);
}
