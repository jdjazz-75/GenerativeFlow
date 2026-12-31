import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import "@/i18n";
import { parseNumber } from "@/lib/format";

import { NumberField } from "./NumberField";

function Example({ error, warning }: { error?: string; warning?: string }) {
  const [text, setText] = useState("");
  return (
    <>
      <NumberField label="Module" unit="MPa" value={text} onChange={setText} error={error} warning={warning} />
      <output>{String(parseNumber(text))}</output>
    </>
  );
}

const field = () => screen.getByRole("textbox", { name: "Module" });

describe("a number typed by the user", () => {
  it.each([
    ["1,24", "1.24"],
    ["1.24", "1.24"],
    [" 30 000 ", "30000"],
    ["3\u202f000,5", "3000.5"],
    ["-2", "-2"],
    [",5", "0.5"],
    ["1e-7", "1e-7"],
  ])("%j is read as %s", async (typed, value) => {
    render(<Example />);
    await userEvent.type(field(), typed);
    expect(screen.getByRole("status")).toHaveTextContent(value);
    expect(field()).toHaveValue(typed);
    expect(field()).not.toBeInvalid();
  });

  it.each(["abc", "1,2,3", "1.234,5", "12 MPa", "-", "1e999"])("%j is not a number, and this is said", async (typed) => {
    render(<Example />);
    await userEvent.type(field(), typed);
    expect(screen.getByRole("status")).toHaveTextContent("null");
    expect(field()).toBeInvalid();
    expect(field()).toHaveAccessibleDescription(/Écrivez un nombre/);
  });

  it("says its unit, its warning and its error", () => {
    const { rerender } = render(<Example warning="inhabituel" />);
    expect(field()).toHaveAccessibleDescription("MPa inhabituel");
    expect(field()).not.toBeInvalid();
    rerender(<Example warning="inhabituel" error="impossible" />);
    expect(field()).toHaveAccessibleDescription("MPa impossible");
    expect(field()).toBeInvalid();
  });
});
