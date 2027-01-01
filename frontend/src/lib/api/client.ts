import createClient from "openapi-fetch";

import type { components, paths } from "./schema";

export type Job = components["schemas"]["Job"];
export type EngineEvent = components["schemas"]["EngineEvent"];
export type SystemInfo = components["schemas"]["SystemInfo"];
export type Preferences = components["schemas"]["Preferences"];
export type PanelLayout = components["schemas"]["PanelLayout"];
export type ErrorInfo = components["schemas"]["ErrorInfo"];
export type ModelState = components["schemas"]["ModelState"];
export type Part = components["schemas"]["Part"];
export type SolidChoice = components["schemas"]["SolidChoice"];
export type SolidCandidate = components["schemas"]["SolidCandidate"];
export type Face = components["schemas"]["Face"];
export type Hole = components["schemas"]["Hole"];
export type MeshRange = components["schemas"]["MeshRange"];
export type OpenProject = components["schemas"]["OpenProject"];
export type ProjectContent = components["schemas"]["ProjectContent"];
export type Study = components["schemas"]["Study"];
export type Support = components["schemas"]["Support"];
export type PreservedRegion = components["schemas"]["PreservedRegion"];
export type ShownRegion = components["schemas"]["ShownRegion"];
export type LoadCase = components["schemas"]["LoadCase"];
export type Load = components["schemas"]["Load"];
export type Obstacle = components["schemas"]["Obstacle"];
export type CylinderObstacle = components["schemas"]["CylinderObstacle"];
export type BoxObstacle = components["schemas"]["BoxObstacle"];
export type LoadDirection = components["schemas"]["LoadDirection"];
export type DirectionKind = components["schemas"]["DirectionKind"];
export type ForceUnit = components["schemas"]["ForceUnit"];
export type StudyReport = components["schemas"]["StudyReport"];
export type Check = components["schemas"]["Check"];
export type CheckCode = components["schemas"]["CheckCode"];
export type Movement = components["schemas"]["Movement"];
export type ProjectList = components["schemas"]["ProjectList"];
export type ProjectSummary = components["schemas"]["ProjectSummary"];
export type Material = components["schemas"]["Material"];
export type LibraryMaterial = components["schemas"]["LibraryMaterial"];
export type MaterialLibrary = components["schemas"]["MaterialLibrary"];
export type Verification = components["schemas"]["Verification"];
export type ReferenceCheck = components["schemas"]["ReferenceCheck"];
export type Analysis = components["schemas"]["Analysis"];
export type AnalysisRequest = components["schemas"]["AnalysisRequest"];
export type CaseResult = components["schemas"]["CaseResult"];
export type QualityInfo = components["schemas"]["QualityInfo"];
export type WallReport = components["schemas"]["WallReport"];
type UnitCorrection = components["schemas"]["UnitCorrection"];

/** Codes sent by the engine, plus those the browser finds out by itself. */
export type ErrorCode = ErrorInfo["code"] | "engine_unreachable" | "file_unreadable" | "several_files";

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly params: Record<string, string | number> = {},
  ) {
    super(code);
  }
}

const http = createClient<paths>({ baseUrl: window.location.origin });

/** A raw body: the generated types have no word for it, and it must be sent as it is. */
const raw = (content: Blob, type: string) => ({
  body: content as unknown as string,
  bodySerializer: (body: string) => body,
  headers: { "content-type": type },
});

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

/** Address of the picture of a project, for an image of the page. */
export const thumbnailUrl = (name: string, version: string) =>
  `/api/projects/thumbnail?${new URLSearchParams({ name, version }).toString()}`;

export const api = {
  startJob: (kind: components["schemas"]["JobRequest"]["kind"]) => call(http.POST("/api/jobs", { body: { kind } })),
  cancelJob: (id: string) => call(http.POST("/api/jobs/{job_id}/cancel", { params: { path: { job_id: id } } })),
  systemInfo: () => call(http.GET("/api/system")),
  openLogs: () => call(http.POST("/api/system/open-logs")),
  /** Null when the computation was never verified on this PC. */
  readVerification: () => call(http.GET("/api/verification")),
  startVerification: () => call(http.POST("/api/verification")),
  /** The first display waits for them, but not for ever. */
  loadPreferences: () => call(http.GET("/api/preferences", { signal: AbortSignal.timeout(2000) })),
  /** `keepalive` lets the request finish when the page is being closed. */
  savePreferences: (preferences: Preferences) =>
    call(http.PUT("/api/preferences", { body: preferences, keepalive: true })),
  // The client turns the fixed-length lists of the schema into plain ones.
  readModel: () => call(http.GET("/api/model")) as Promise<ModelState>,
  importFile: async (file: File) => {
    try {
      await file.slice(0, 1).arrayBuffer();
    } catch {
      throw new ApiError("file_unreadable"); // moved or locked: sending it would look like a stopped engine
    }
    return call(
      http.POST("/api/model/import", {
        params: { query: { file_name: file.name } },
        ...raw(file, "application/octet-stream"),
      }),
    );
  },
  chooseSolid: (choiceId: string, index: number) =>
    call(http.POST("/api/model/solid", { body: { choice_id: choiceId, index } })),
  dropChoice: () => call(http.DELETE("/api/model/choice")),
  correctUnit: (partId: string, unit: UnitCorrection["unit"]) =>
    call(http.POST("/api/model/unit", { body: { part_id: partId, unit } })),
  listProjects: () => call(http.GET("/api/projects")),
  openProject: (name: string) => call(http.POST("/api/projects/open", { body: { name } })),
  renameProject: (name: string, newName: string) =>
    call(http.POST("/api/projects/rename", { body: { name, new_name: newName } })),
  /** The answer holds the name of the copy. */
  duplicateProject: (name: string) => call(http.POST("/api/projects/duplicate", { body: { name } })),
  /** To the recycle bin of Windows. */
  deleteProject: (name: string) => call(http.POST("/api/projects/delete", { body: { name } })),
  /** Without a name, the folder that holds all the projects. */
  showProjectFolder: (name: string | null) => call(http.POST("/api/projects/show", { body: { name } })),
  /** Null for the default folder. */
  moveProjects: (folder: string | null) => call(http.PUT("/api/projects/location", { body: { folder } })),
  readProject: () => call(http.GET("/api/project")) as Promise<OpenProject | null>,
  saveContent: (change: components["schemas"]["ProjectContentChange"]) =>
    call(http.PUT("/api/project/content", { body: change, keepalive: true })) as Promise<OpenProject>,
  /** Refused if this part is no longer the one of the open project. */
  saveThumbnail: (partId: string, picture: Blob) =>
    call(http.PUT("/api/project/thumbnail", { params: { query: { part_id: partId } }, ...raw(picture, "image/png") })),
  closeProject: () => call(http.DELETE("/api/project")),
  /** Says what is missing or wrong. Nothing is saved, and a study that is not saved yet can be sent. */
  checkStudy: (partId: string, study: Study, signal: AbortSignal) =>
    call(http.POST("/api/study/check", { body: { part_id: partId, study }, signal })) as Promise<StudyReport>,
  /** The matter kept under these faces, in the format of the mesh of the part. */
  preservedMesh: (partId: string, regions: ShownRegion[], signal: AbortSignal) =>
    call(http.POST("/api/study/preserved", { body: { part_id: partId, regions }, signal, parseAs: "arrayBuffer" })),
  /** The thinnest wall of the part. It does not depend on the study. */
  measureWalls: (partId: string, signal: AbortSignal) =>
    call(http.POST("/api/study/walls", { body: { part_id: partId }, signal })) as Promise<WallReport>,
  /** The size of their cells on the open part, and whether this PC has enough free memory now. */
  readQualities: () => call(http.GET("/api/analyses/qualities")),
  /** The last one of each study that was analysed. */
  listAnalyses: () => call(http.GET("/api/analyses")) as Promise<Analysis[]>,
  startAnalysis: (request: AnalysisRequest) => call(http.POST("/api/analyses", { body: request })),
  /** The values at each point of the surface: see `parseSurface`. */
  loadSurface: (id: string) =>
    call(
      http.GET("/api/analyses/{analysis_id}/surface", {
        params: { path: { analysis_id: id } },
        parseAs: "arrayBuffer",
      }),
    ),
  listMaterials: () => call(http.GET("/api/materials")),
  /** Without a previous name, the material is a new one. */
  saveMaterial: (previousName: string | null, material: Material) =>
    call(http.PUT("/api/materials", { body: { previous_name: previousName, material } })),
  deleteMaterial: (name: string) => call(http.POST("/api/materials/delete", { body: { name } })),
  /** Give a supplied material its first values again. */
  resetMaterial: (name: string) => call(http.POST("/api/materials/reset", { body: { name } })),
  loadMesh: (id: string) =>
    call(
      http.GET("/api/model/meshes/{mesh_id}", { params: { path: { mesh_id: id } }, parseAs: "arrayBuffer" }),
    ),
};
