import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import "@/i18n";
import { usePreferences } from "@/lib/preferences/preferencesStore";

import { SidePanel } from "./SidePanel";

const panel = (name = "Navigateur") => screen.getByRole("region", { name });
const edge = () => screen.getByRole("separator", { name: "Largeur du panneau" });
const saved = () => usePreferences.getState().preferences;

function drag(from: number, ...to: number[]) {
  fireEvent.pointerDown(edge(), { button: 0, clientX: from });
  for (const clientX of to) fireEvent.pointerMove(edge(), { clientX });
}

beforeEach(() => {
  HTMLElement.prototype.setPointerCapture = vi.fn(); // missing in jsdom
  usePreferences.setState(usePreferences.getInitialState());
});

describe("left panel", () => {
  beforeEach(() => {
    render(
      <SidePanel side="left" title="Navigateur">
        contenu
      </SidePanel>,
    );
  });

  it("follows the mouse, between its limits", () => {
    drag(260, 300, 330);
    expect(panel()).toHaveStyle({ width: "330px" });
    fireEvent.pointerMove(edge(), { clientX: 2000 });
    expect(panel()).toHaveStyle({ width: "480px" });
    fireEvent.pointerMove(edge(), { clientX: 0 });
    expect(panel()).toHaveStyle({ width: "200px" });
    fireEvent.pointerMove(edge(), { clientX: 280.6 }); // the edge is under the mouse again
    expect(saved().left_panel).toEqual({ width: 281, collapsed: false });
  });

  it("stops following when the button is released, even outside the window", () => {
    drag(260, 300);
    fireEvent.lostPointerCapture(edge());
    fireEvent.pointerMove(edge(), { clientX: 400 });
    expect(saved().left_panel.width).toBe(300);
  });

  it("obeys the keyboard", async () => {
    edge().focus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowLeft}");
    expect(edge()).toHaveAttribute("aria-valuenow", "270");
    await userEvent.keyboard("{End}{ArrowRight}");
    expect(saved().left_panel.width).toBe(480);
    await userEvent.keyboard("{Home}{ArrowLeft}");
    expect(saved().left_panel.width).toBe(200);
  });

  it("collapses to a button that opens it again at the same width", async () => {
    drag(260, 330);
    fireEvent.lostPointerCapture(edge());
    await userEvent.click(screen.getByRole("button", { name: "Replier le panneau" }));
    expect(saved().left_panel).toEqual({ width: 330, collapsed: true });
    expect(screen.queryByText("contenu")).toBeNull();
    expect(screen.queryByRole("separator")).toBeNull();

    const open = within(panel()).getByRole("button", { name: "Rouvrir le panneau" });
    expect(open).toHaveFocus(); // the keyboard can undo at once
    await userEvent.click(open);
    expect(panel()).toHaveStyle({ width: "330px" });
    expect(screen.getByText("contenu")).toBeVisible();
  });
});

describe("right panel", () => {
  it("grows towards the left", async () => {
    render(
      <SidePanel side="right" title="Propriétés">
        contenu
      </SidePanel>,
    );
    drag(1000, 960);
    fireEvent.lostPointerCapture(edge());
    expect(saved().right_panel.width).toBe(340);
    edge().focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(saved().right_panel.width).toBe(350);
    expect(saved().left_panel.width).toBe(260);
  });

  it("shows a temporary panel even when the usual one is collapsed", async () => {
    usePreferences.getState().change({ right_panel: { width: 340, collapsed: true } });
    const onClose = vi.fn();
    render(
      <SidePanel side="right" title="À propos" onClose={onClose}>
        contenu
      </SidePanel>,
    );
    expect(panel("À propos")).toHaveStyle({ width: "340px" });
    expect(screen.queryByRole("button", { name: "Replier le panneau" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(saved().right_panel.collapsed).toBe(true);
  });
});
