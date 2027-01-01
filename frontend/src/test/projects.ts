import type { OpenProject, ProjectList, ProjectSummary, Study } from "@/lib/api/client";

import { PLA } from "./materials";

/** As it is when a part has just been imported. */
export const emptyStudy: Study = {
  id: "study",
  number: 1,
  name: null,
  material: PLA,
  target_mass_percent: 30,
  supports: [],
  load_cases: [{ id: "case", number: 1, name: null, weight: 1, loads: [] }],
  preserved: [],
  obstacles: [],
};

export const openedProject: OpenProject = {
  id: "opening",
  name: "Équerre",
  revision: 0,
  content: {
    note: "",
    studies: [emptyStudy],
    active_study_id: "study",
    quality: "standard",
  },
  part_id: "part",
  needs_thumbnail: false,
};

/** The same project, with another study. */
export const projectWith = (study: Partial<Study>): OpenProject => ({
  ...openedProject,
  content: { ...openedProject.content, studies: [{ ...emptyStudy, ...study }] },
});

export const summary = (name: string, changes: Partial<ProjectSummary> = {}): ProjectSummary => ({
  name,
  state: "ready",
  has_previous: false,
  modified_at: "2026-12-30T12:00:00Z",
  note: "",
  thumbnail: null,
  ...changes,
});

export const projectList = (...projects: ProjectSummary[]): ProjectList => ({
  folder: "D:\\Documents\\GenerativeFlow",
  is_default_folder: true,
  problem: null,
  projects,
});
