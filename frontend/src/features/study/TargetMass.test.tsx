import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import "@/i18n";
import { useEngine } from "@/lib/engine/engineStore";
import { useProject } from "@/lib/project/projectStore";
import { useStudyStore } from "@/lib/study/studyStore";
import { ASA } from "@/test/materials";
import { examplePart as part } from "@/test/parts";
import { currentStudy, openStudy } from "@/test/studies";

import { TargetMass } from "./TargetMass";

const field = () => screen.getByRole("textbox", { name: "Part du volume de départ" });
const estimated = () => screen.getByText("Masse estimée").nextSibling?.textContent;
const write = async (text: string) => {
  await userEvent.clear(field());
  await userEvent.type(field(), text);
};

beforeEach(() => {
  openStudy();
  render(<TargetMass part={part} />);
});

describe("the target mass", () => {
  it("gives the mass of the part while the user is typing, and changes the study once", async () => {
    expect(field()).toHaveValue("30");
    expect(estimated()).toBe("22,3 g"); // 60 cm³ of PLA
    expect(screen.getByText("Pièce pleine").nextSibling).toHaveTextContent("74,4 g");
    await write("45,5");
    expect(estimated()).toBe("33,9 g");
    expect(currentStudy().target_mass_percent).toBe(30);
    await userEvent.keyboard("{Enter}");
    expect(currentStudy().target_mass_percent).toBe(45.5);
    await userEvent.tab();
    expect(useProject.getState().past).toHaveLength(1);
    act(() => useProject.getState().undo());
    expect(field()).toHaveValue("30");
  });

  it("changes when the field is left", async () => {
    await write("20");
    await userEvent.tab();
    expect(currentStudy().target_mass_percent).toBe(20);
  });

  it("follows the material", () => {
    act(() => useProject.getState().change({ studies: [{ ...currentStudy(), material: ASA }] }));
    expect(estimated()).toBe("19,3 g");
  });

  it.each(["4,9", "90,1", "", "x"])("refuses %s beside the field", async (text) => {
    await userEvent.clear(field());
    if (text) await userEvent.type(field(), text);
    await userEvent.tab();
    expect(field()).toBeInvalid();
    expect(estimated()).toBe("–");
    expect(currentStudy().target_mass_percent).toBe(30);
    await userEvent.type(field(), "{Escape}");
    expect(field()).toHaveValue("30");
  });

  it("receives the keyboard when the check list leads there", () => {
    act(() => useStudyStore.getState().want("target_mass"));
    expect(field()).toHaveFocus();
    expect(useStudyStore.getState().wanted).toBeNull();
  });

  it("cannot change without the engine, and says why", async () => {
    act(() => useEngine.setState({ status: "lost" }));
    await userEvent.type(field(), "5");
    expect(field()).toHaveValue("30");
    expect(field()).toHaveAccessibleDescription(/start\.bat/);
  });
});
