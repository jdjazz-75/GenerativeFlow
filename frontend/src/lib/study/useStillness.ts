import { useEffect, useState } from "react";

/** Several changes in a row are only sent once. */
const DELAY_MS = 150;

/** False just after a change. */
export function useStillness(value: unknown) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), DELAY_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled === value;
}
