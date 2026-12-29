import createClient from "openapi-fetch";

import type { components, paths } from "./schema";

export type Job = components["schemas"]["Job"];
export type EngineEvent = components["schemas"]["EngineEvent"];
export type SystemInfo = components["schemas"]["SystemInfo"];
export type Preferences = components["schemas"]["Preferences"];
export type PanelLayout = components["schemas"]["PanelLayout"];
export type ErrorInfo = components["schemas"]["ErrorInfo"];

/** Codes sent by the engine, plus the one the browser finds out by itself. */
export type ErrorCode = ErrorInfo["code"] | "engine_unreachable";

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly params: Record<string, string | number> = {},
  ) {
    super(code);
  }
}

const http = createClient<paths>({ baseUrl: window.location.origin });

/** Return the data of a call, or throw an ApiError the interface can translate. */
async function call<T>(request: Promise<{ data?: T; error?: unknown }>): Promise<T> {
  let result;
  try {
    result = await request;
  } catch {
    throw new ApiError("engine_unreachable");
  }
  if (result.error === undefined) return result.data as T;
  const info = result.error as Partial<ErrorInfo>;
  // A development proxy answers without our error shape when the engine is stopped.
  throw info.code ? new ApiError(info.code, info.params) : new ApiError("engine_unreachable");
}

export const api = {
  startJob: (kind: Job["kind"]) => call(http.POST("/api/jobs", { body: { kind } })),
  cancelJob: (id: string) => call(http.POST("/api/jobs/{job_id}/cancel", { params: { path: { job_id: id } } })),
  systemInfo: () => call(http.GET("/api/system")),
  openLogs: () => call(http.POST("/api/system/open-logs")),
  /** The first display waits for them, but not for ever. */
  loadPreferences: () => call(http.GET("/api/preferences", { signal: AbortSignal.timeout(2000) })),
  /** `keepalive` lets the request finish when the page is being closed. */
  savePreferences: (preferences: Preferences) =>
    call(http.PUT("/api/preferences", { body: preferences, keepalive: true })),
};
