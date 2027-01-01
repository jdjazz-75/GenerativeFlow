import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import i18next from "@/i18n";
import { api, type Job, type Study } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { useProject } from "@/lib/project/projectStore";
import { changeStudy } from "@/lib/study/edit";
import { answerFineness, qualityInfos } from "@/test/analyses";
import { examplePart as part } from "@/test/parts";
import { load, openStudy, region, simpleStudy, support, withLoads } from "@/test/studies";

import { QualityField } from "./QualityField";

const WARNING = "Trop mince pour cette qualité";
const radio = (name: string) => screen.getByRole("radio", { name });
const warning = () => screen.queryByText(WARNING);
const proposal = () => screen.queryByRole("button", { name: /^Choisir/ });
const quality = () => useProject.getState().opened?.content.quality;

/** With nothing kept that is thinner than the cells, unless the study says so. */
const thick: Study = {
  ...simpleStudy,
  supports: [{ ...support, preserved_thickness_mm: 20 }],
  ...withLoads({ ...load, preserved_thickness_mm: 20 }),
};

async function show(study: Study = thick, chosen: ReturnType<typeof quality> = "standard") {
  openStudy(study);
  act(() => useProject.getState().change({ quality: chosen }));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <QualityField part={part} />
    </QueryClientProvider>,
  );
  await vi.waitFor(() => expect(radio("Standard")).toHaveAccessibleDescription(/./));
  await act(() => Promise.resolve()); // the walls answer too
}

beforeEach(() => {
  answerFineness();
});
afterEach(() => i18next.changeLanguage("fr"));

describe("the choice of a quality", () => {
  it("shows the size of the voxels that each one gives on this part", async () => {
    await show();
    expect(screen.getAllByRole("radio").map((one) => (one as HTMLInputElement).labels?.[0]?.textContent)).toEqual([
      "Aperçu",
      "Standard",
      "Fin",
      "Très fin",
    ]);
    expect(radio("Standard")).toBeChecked();
    expect(radio("Aperçu")).toHaveAccessibleDescription("Voxels de 1,34 mm");
    expect(radio("Très fin")).toHaveAccessibleDescription("Voxels de 0,392 mm");
  });

  it("is kept with the project, and is not a change of the study", async () => {
    await show();
    useProject.setState({ unsaved: false });
    await userEvent.click(radio("Fin"));
    expect(radio("Fin")).toBeChecked();
    expect(quality()).toBe("fine");
    expect(useProject.getState()).toMatchObject({ unsaved: true, past: [] });
  });

  it("greys a quality that needs more memory than what is free, and says how much", async () => {
    answerFineness(null, ["very_fine"]);
    await show();
    expect(radio("Très fin")).toBeDisabled();
    expect(radio("Très fin")).toHaveAccessibleDescription(/^Demande environ 2,8 Go de mémoire/);
    expect(radio("Fin")).toBeEnabled();
  });

  it("does not count what the computation that is running has taken", async () => {
    answerFineness(null, ["fine", "very_fine"]);
    await show();
    expect(radio("Fin")).toBeDisabled();
    const job = { id: "1", kind: "analyse", status: "running" } as Job;
    act(() => useEngine.setState({ job }));
    await vi.waitFor(() => expect(radio("Fin")).toBeEnabled());
    answerFineness();
    act(() => useEngine.setState({ job: { ...job, status: "succeeded" } }));
    await vi.waitFor(() => expect(radio("Très fin")).toBeEnabled());
  });

  it("looks at the memory again when the user comes back to the page", async () => {
    answerFineness(null, ["very_fine"]);
    await show();
    expect(radio("Très fin")).toBeDisabled();
    answerFineness();
    act(() => void window.dispatchEvent(new Event("focus")));
    await vi.waitFor(() => expect(radio("Très fin")).toBeEnabled());
  });

  it("stays possible while the sizes are not known", () => {
    openStudy(thick);
    vi.spyOn(api, "readQualities").mockReturnValue(new Promise(() => undefined));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <QualityField part={part} />
      </QueryClientProvider>,
    );
    expect(radio("Fin")).toBeEnabled();
    expect(warning()).not.toBeInTheDocument();
  });
});

describe("a part that is too thin for the quality", () => {
  it("is not mentioned when two voxels fit in everything", async () => {
    answerFineness(1.7);
    await show();
    expect(warning()).not.toBeInTheDocument();
  });

  it("is told with the thickness of its wall, and the first quality that suits it is one click away", async () => {
    answerFineness(1.5);
    await show(thick, "preview");
    expect(warning()).toBeVisible();
    expect(screen.getByText(/La paroi la plus mince de la pièce mesure 1,5 mm/)).toBeVisible();
    expect(screen.getByText(/soit 2,68 mm ici/)).toBeVisible();
    expect(proposal()).toHaveAccessibleName("Choisir Fin"); // Standard needs 1.69 mm
    await userEvent.click(proposal() as HTMLElement);
    expect(quality()).toBe("fine");
    expect(warning()).not.toBeInTheDocument();
  });

  it("names what keeps too little matter, and follows the study", async () => {
    const thin = { ...thick, supports: [support], preserved: [{ ...region, number: 2, thickness_mm: 2 }] };
    await show(thin, "preview");
    expect(screen.getByText(/Zone conservée 2 \(2 mm\)\./)).toBeVisible();
    expect(screen.queryByText(/Fixation 1/)).not.toBeInTheDocument(); // 3 mm are enough
    expect(screen.queryByText(/paroi/)).not.toBeInTheDocument();
    act(() => changeStudy((study) => ({ ...study, supports: [{ ...support, preserved_thickness_mm: 1 }] })));
    expect(screen.getByText(/Fixation 1 \(1 mm\) et Zone conservée 2 \(2 mm\)\./)).toBeVisible();
    expect(proposal()).toHaveAccessibleName("Choisir Très fin");
  });

  it("is told together with its wall, for the quality that suits both", async () => {
    answerFineness(1.5);
    await show({ ...thick, preserved: [{ ...region, thickness_mm: 1 }] });
    expect(screen.getAllByText(WARNING)).toHaveLength(1);
    expect(screen.getByText(/mesure 1,5 mm/)).toBeVisible();
    expect(screen.getByText(/Zone conservée 1 \(1 mm\)\./)).toBeVisible();
    expect(proposal()).toHaveAccessibleName("Choisir Très fin");
  });

  it("may be too thin for all of them: the result will be an approximation", async () => {
    answerFineness(0.5);
    await show(thick, "very_fine");
    expect(warning()).toBeVisible();
    expect(screen.getByText(/Aucune qualité n'est assez fine/)).toBeVisible();
    expect(proposal()).not.toBeInTheDocument();
  });

  it("may need more memory than what is free", async () => {
    answerFineness(1, ["very_fine"]);
    await show();
    expect(proposal()).toHaveAccessibleName("Choisir Très fin");
    expect(proposal()).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(proposal() as HTMLElement);
    expect(quality()).toBe("standard");
  });

  it("does not wait for the walls to speak of the matter to keep", async () => {
    vi.spyOn(api, "measureWalls").mockReturnValue(new Promise(() => undefined));
    await show({ ...thick, preserved: [{ ...region, thickness_mm: 1 }] });
    expect(warning()).toBeVisible();
  });

  it("is told in English too", async () => {
    await i18next.changeLanguage("en");
    answerFineness(1.5);
    openStudy(thick);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <QualityField part={part} />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("Too thin for this quality")).toBeVisible();
    expect(screen.getByRole("button", { name: "Choose Fine" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "Preview" })).toHaveAccessibleDescription("Voxels of 1.34 mm");
  });
});

it("matches the sizes of the engine in the tests", () => {
  // 60,000 mm³ cut into 25,000 cells, then 100,000, 250,000 and 1,000,000
  const expected = [25_000, 100_000, 250_000, 1_000_000].map((cells) => Math.cbrt(part.volume_mm3 / cells));
  qualityInfos().forEach((info, index) => expect(info.cell_size_mm).toBeCloseTo(expected[index] ?? 0, 3));
});
