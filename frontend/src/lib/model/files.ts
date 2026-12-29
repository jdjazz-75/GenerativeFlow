import type { ErrorCode } from "@/lib/api/client";

export const STEP_EXTENSIONS = [".step", ".stp"];
const MESH_EXTENSIONS = [".stl", ".obj", ".3mf"];

export const extensionOf = (name: string) => /\.[^.]+$/.exec(name)?.[0].toLowerCase() ?? "";

/** Why a file cannot be imported, judging by its name, or null. The engine checks it again. */
export function fileNameProblem(name: string): ErrorCode | null {
  const extension = extensionOf(name);
  if (STEP_EXTENSIONS.includes(extension)) return null;
  return MESH_EXTENSIONS.includes(extension) ? "mesh_format" : "unsupported_format";
}
