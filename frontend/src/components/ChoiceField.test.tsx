import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { ChoiceField } from "./ChoiceField";

it("offers every choice, and says why one of them cannot be made", async () => {
  const onChange = vi.fn();
  render(
    <ChoiceField
      label="Type"
      value="fixed"
      choices={[
        { value: "fixed", label: "Fixe", help: "Vissée ou collée." },
        { value: "sliding", label: "Appui glissant" },
        { value: "other", label: "Autre", blocked: "Pas encore." },
      ]}
      onChange={onChange}
    />,
  );
  expect(screen.getByRole("radiogroup", { name: "Type" })).toBeVisible();
  const radio = (name: string) => screen.getByRole("radio", { name });
  expect(radio("Fixe")).toBeChecked();
  expect(radio("Fixe")).toHaveAccessibleDescription("Vissée ou collée.");
  expect(radio("Autre")).toBeDisabled();
  expect(radio("Autre")).toHaveAccessibleDescription("Pas encore.");
  await userEvent.click(radio("Autre"));
  expect(onChange).not.toHaveBeenCalled();
  await userEvent.click(screen.getByText("Appui glissant"));
  expect(onChange).toHaveBeenCalledExactlyOnceWith("sliding");
});
