import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Settings } from "lucide-react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Menu } from "./Menu";

const onEscape = vi.fn<(event: KeyboardEvent) => void>();

const onMore = vi.fn();

function Example() {
  const [chosen, setChosen] = useState("b");
  const options = ["a", "b", "c"].map((name) => ({
    label: name,
    checked: name === chosen,
    onSelect: () => setChosen(name),
  }));
  return (
    <>
      <Menu
        icon={Settings}
        label="menu"
        title="title"
        options={options}
        actions={[{ label: "more", onSelect: onMore }]}
      />
      <button type="button">other</button>
    </>
  );
}

const button = () => screen.getByRole("button", { name: "menu" });
const option = (name: string) => screen.getByRole("menuitemradio", { name });

beforeEach(() => {
  render(<Example />);
});

describe("menu", () => {
  it("shows the current choice, then closes on another one", async () => {
    expect(button()).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(button());
    expect(button()).toHaveAttribute("aria-expanded", "true");
    expect(option("b")).toBeChecked();
    await userEvent.click(option("c"));
    expect(screen.queryByRole("menu")).toBeNull();
    await userEvent.click(button());
    expect(option("c")).toBeChecked();
  });

  it("obeys the keyboard", async () => {
    button().focus();
    await userEvent.keyboard("{Enter}");
    expect(option("b")).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(option("a")).toHaveFocus(); // after the last one, the first one
    await userEvent.keyboard("{ArrowUp}{Home}{End}{ArrowUp}");
    expect(option("c")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(button()).toHaveFocus();
  });

  it("closes on an action, which is not one of the choices", async () => {
    await userEvent.click(button());
    await userEvent.click(screen.getByRole("menuitem", { name: "more" }));
    expect(onMore).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("closes on Escape without any other effect", async () => {
    window.addEventListener("keydown", onEscape, { once: true });
    await userEvent.click(button());
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(button()).toHaveFocus();
    expect(onEscape).not.toHaveBeenCalled();
  });

  it("closes when the user goes elsewhere", async () => {
    await userEvent.click(button());
    await userEvent.click(screen.getByRole("button", { name: "other" }));
    expect(screen.queryByRole("menu")).toBeNull();
    await userEvent.click(button());
    await userEvent.click(button());
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
