import type { OpenProject, ProjectList, ProjectSummary } from "@/lib/api/client";

export const openedProject: OpenProject = {
  id: "opening",
  name: "Équerre",
  revision: 0,
  content: {
    note: "",
    study: {
      material: {
        name: "PLA",
        young_modulus_mpa: 3000,
        poisson_ratio: 0.35,
        tensile_strength_mpa: 45,
        layer_strength_percent: 55,
        density_g_cm3: 1.24,
        note: "",
      },
    },
  },
  part_id: "part",
  needs_thumbnail: false,
};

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
