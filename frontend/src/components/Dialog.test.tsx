import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import "@/i18n";

import { Dialog } from "./Dialog";

const onConfirm = vi.fn();
const onClose = vi.fn();
const onWindowKey = vi.fn();

beforeEach(() => {
  for (const mock of [onConfirm, onClose, onWindowKey]) mock.mockReset();
  window.addEventListener("keydown", onWindowKey);
  return () => window.removeEventListener("keydown", onWindowKey);
});

const show = () =>
  render(
    <Dialog title="Renommer" onConfirm={onConfirm} onClose={onClose}>
      <input aria-label="Nom" />
      <button type="button">Autre</button>
    </Dialog>,
  );

describe("a dialog", () => {
  it("has a name, and points at no answer", () => {
    show();
    expect(screen.getByRole("dialog", { name: "Renommer" })).toHaveFocus();
  });

  it("is accepted with Enter and left with Escape, without the rest of the page noticing", async () => {
    show();
    await userEvent.click(screen.getByRole("textbox"));
    await userEvent.keyboard("{Enter}");
    expect(onConfirm).toHaveBeenCalledOnce();
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
    expect(onWindowKey).not.toHaveBeenCalled();
  });

  it("leaves Enter to a button, and ignores a key held since before", async () => {
    show();
    screen.getByRole("button").focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.click(screen.getByRole("textbox"));
    screen.getByRole("textbox").dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true }),
    );
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
