import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import "@/i18n";
import { examplePart as part } from "@/test/parts";
import { useSection } from "@/viewer/section";

import { SectionPanel } from "./SectionPanel";

const slider = () => screen.getByRole("slider", { name: "Position" });
const slideTo = (value: string) => fireEvent.change(slider(), { target: { value } });

beforeEach(() => {
  useSection.setState(useSection.getInitialState());
  render(<SectionPanel part={part} />);
});

describe("settings of the section plane", () => {
  it("are shown only while the plane cuts this part", () => {
    expect(screen.queryByRole("slider")).toBeNull();
    act(() => useSection.getState().cut({ ...part, id: "previous" }, "x"));
    expect(screen.queryByRole("slider")).toBeNull();
    act(() => useSection.getState().cut(part, "x"));
    expect(slider()).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(screen.queryByRole("slider")).toBeNull();
    expect(useSection.getState().section).toBeNull();
  });

  it("give the position in mm, from one end of the part to the other", () => {
    act(() => useSection.getState().cut(part, "x"));
    expect(slider()).toHaveAttribute("aria-valuetext", "0 mm");
    slideTo("-125");
    expect(slider()).toHaveAttribute("aria-valuetext", "-12,5 mm");
    expect(screen.getByText("-12,5 mm")).toBeInTheDocument();
    slideTo("400");
    expect(useSection.getState().section?.position).toBe(40);
  });

  it("change the axis and the visible side", () => {
    act(() => useSection.getState().cut(part, "x"));
    slideTo("50");
    fireEvent.click(screen.getByRole("radio", { name: "Z" }));
    expect(screen.getByRole("radio", { name: "Z" })).toBeChecked();
    const before = useSection.getState().section;
    expect(before).toMatchObject({ axis: "z", position: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Inverser le côté" }));
    expect(useSection.getState().section?.hiddenSide).toBe(-(before?.hiddenSide ?? 0));
  });
});
