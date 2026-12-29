import type { TFunction } from "i18next";

import { ApiError, type ErrorCode } from "./client";

/** Text for the user. A code without translation does not compile. */
export function describeError(t: TFunction, code: ErrorCode, params: Record<string, string | number> = {}) {
  return t(`errors.${code}`, params);
}

export function describeUnknownError(t: TFunction, error: unknown) {
  return error instanceof ApiError ? describeError(t, error.code, error.params) : describeError(t, "internal_error");
}
