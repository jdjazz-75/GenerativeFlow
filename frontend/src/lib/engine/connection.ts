import type { EngineEvent } from "@/lib/api/client";

import { useEngine } from "./engineStore";

export const RETRY_MS = 1000;
/** The engine speaks at least once per second. */
export const SILENCE_MS = 4000;

type Source = Pick<EventSource, "onmessage" | "onerror" | "close">;

/**
 * Follow the engine until the returned function is called.
 *
 * Reconnection is ours: EventSource gives up for good after some errors, such as a proxy's 502.
 */
export function followEngine(openSource: () => Source = () => new EventSource("/api/events")): () => void {
  let source: Source | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;

  const lose = () => {
    close();
    useEngine.getState().lose();
    retryTimer = setTimeout(open, RETRY_MS);
  };
  const watchSilence = () => {
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(lose, SILENCE_MS);
  };
  const open = () => {
    source = openSource();
    source.onmessage = (message: MessageEvent<string>) => {
      watchSilence();
      useEngine.getState().receive(JSON.parse(message.data) as EngineEvent);
    };
    source.onerror = lose;
    watchSilence();
  };
  const close = () => {
    clearTimeout(retryTimer);
    clearTimeout(silenceTimer);
    source?.close();
    source = null;
  };

  open();
  return close;
}
