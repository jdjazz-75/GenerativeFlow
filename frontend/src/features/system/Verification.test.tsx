import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import i18n from "@/i18n";
import { api, type Job, type Verification as Result } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";

import { Verification } from "./Verification";

const job: Job = {
  id: "1",
  kind: "verify",
  status: "running",
  progress: 0.4,
  stage: "solving",
  result: null,
  error: null,
};

const passed: Result = {
  date: "2027-01-01T16:05:00Z",
  is_passed: true,
  is_outdated: false,
  checks: [
    {
      code: "beam_deflection",
      unit: "mm",
      expected: 3.36012,
      computed: 3.32316,
      error_percent: -1.1,
      tolerance_percent: 5,
      is_passed: true,
    },
    {
      code: "reactions",
      unit: "N",
      expected: 1200,
      computed: 1200.00001,
      error_percent: 0.000001,
      tolerance_percent: 0.1,
      is_passed: true,
    },
  ],
};

const wrong: Result = {
  ...passed,
  is_passed: false,
  checks: passed.checks.map((check) =>
    check.code === "beam_deflection" ? { ...check, error_percent: -7.33, is_passed: false } : check,
  ),
};

const unanswered: Result = {
  ...passed,
  is_passed: false,
  checks: passed.checks.map((check) =>
    check.code === "beam_deflection" ? { ...check, computed: null, error_percent: null, is_passed: false } : check,
  ),
};

function show(known: Result | null, state: Partial<ReturnType<typeof useEngine.getState>> = {}) {
  const read = vi.spyOn(api, "readVerification").mockResolvedValue(known);
  useEngine.setState({ status: "ready", instanceId: "a", ...state });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Verification />
    </QueryClientProvider>,
  );
  return read;
}

const button = () => screen.getByRole("button", { name: "Vérifier le calcul" });
const line = async (name: string) => within((await screen.findByText(name)).closest("li") as HTMLElement);

beforeEach(() => {
  vi.restoreAllMocks();
  useEngine.setState(useEngine.getInitialState());
});

afterEach(() => i18n.changeLanguage("fr"));

describe("verification of the computation", () => {
  it("says that it was never done", async () => {
    show(null);
    expect(await screen.findByText(/pas encore été vérifié sur ce PC/)).toBeVisible();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("gives, for each case, what was expected, what was found and the difference", async () => {
    show(passed);
    expect(await screen.findByText(/Le calcul est juste/)).toBeVisible();
    expect(screen.getByText(/1 janv\. 2027/)).toBeVisible();
    expect(screen.queryByText(/install\.bat/)).toBeNull();
    const beam = await line("Flèche d'une poutre");
    expect(beam.getByText(/^-1,1\s%$/)).toBeVisible();
    expect(beam.getByText(/Attendu 3,36 mm, calculé 3,32 mm, toléré 5\s%/)).toBeVisible();
    const forces = await line("Équilibre des forces");
    expect(forces.getByText(/^0\s%$/)).toBeVisible();
    expect(forces.getByText(/toléré 0,1\s%/)).toBeVisible();
  });

  it("names the case that is wrong, and warns", async () => {
    show(wrong);
    expect(await screen.findByText(/Ne vous fiez pas/)).toBeVisible();
    expect(screen.queryByText(/Le calcul est juste/)).toBeNull();
    expect(screen.getByText(/effacez le dossier backend\\\.venv, puis lancez install\.bat/)).toBeVisible();
    expect((await line("Flèche d'une poutre")).getByText("Hors tolérance")).toBeInTheDocument();
    expect((await line("Équilibre des forces")).queryByText("Hors tolérance")).toBeNull();
  });

  it.each([
    ["fr", "Flèche d'une poutre", /aucun résultat/i, /^Attendu 3,36 mm, toléré 5\s%$/, /Ne vous fiez pas/],
    ["en", "Deflection of a beam", /no result/i, /^Expected 3.36 mm, tolerance 5%$/, /Do not trust/],
  ])("says, in %s, that a case has no answer, without making up a value", async (language, name, reason, values, verdict) => {
    await i18n.changeLanguage(language);
    show(unanswered);
    expect(await screen.findByText(verdict)).toBeVisible();
    expect(screen.getByText(/backend\\\.venv.*install\.bat/)).toBeVisible();
    const beam = await line(name);
    expect(beam.getByText(reason)).toBeVisible();
    expect(beam.getByText(values)).toBeVisible();
    expect(beam.queryByText(/Hors tolérance|Out of tolerance|NaN|null/)).toBeNull();
    expect(beam.queryByText(/^[-+]?0\s?%$/)).toBeNull();
  });

  it("asks for another one when the computation has changed", async () => {
    show({ ...passed, is_outdated: true });
    expect(await screen.findByText(/a changé depuis/)).toBeVisible();
    expect(screen.queryByText(/Le calcul est juste/)).toBeNull();
  });

  it("starts, then reads the result when it ends", async () => {
    const start = vi.spyOn(api, "startVerification").mockResolvedValue({ ...job, status: "queued" });
    const read = show(null);
    await screen.findByText(/pas encore/);
    await userEvent.click(button());
    expect(start).toHaveBeenCalledOnce();
    act(() => useEngine.setState({ job }));
    expect(screen.getByText(/barre d'état/)).toBeVisible();
    read.mockResolvedValue(wrong);
    const error = { code: "verification_failed" as const, params: { case: "beam_deflection" } };
    act(() => useEngine.setState({ job: { ...job, status: "failed", error } }));
    expect(await screen.findByText(/Ne vous fiez pas/)).toBeVisible();
  });

  it.each([
    ["another job runs", { job: { ...job, kind: "import_step" } }, "déjà en cours"],
    ["the engine is lost", { status: "lost" }, "start.bat"],
  ] as const)("is blocked with its reason when %s", async (_, state, reason) => {
    const start = vi.spyOn(api, "startVerification");
    show(null, state);
    expect(button()).toHaveAttribute("aria-disabled", "true");
    await userEvent.hover(button());
    expect(screen.getByRole("tooltip")).toHaveTextContent(reason);
    await userEvent.click(button());
    expect(start).not.toHaveBeenCalled();
  });

  it("speaks English", async () => {
    await i18n.changeLanguage("en");
    show(passed);
    const beam = await line("Deflection of a beam");
    expect(beam.getByText("-1.1%")).toBeVisible();
    expect(beam.getByText("Expected 3.36 mm, computed 3.32 mm, tolerance 5%")).toBeVisible();
  });
});
