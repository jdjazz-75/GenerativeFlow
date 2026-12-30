import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ContextMenu } from "./ContextMenu";

const onClose = vi.fn();
const onFirst = vi.fn();
const onBlocked = vi.fn();
const onEscape = vi.fn();

const item = (name: RegExp) => screen.getByRole("menuitem", { name });

function open(place = { x: 100, y: 50 }) {
  const actions = [
    { label: "first", onSelect: onFirst },
    { label: "second", blocked: "not now", onSelect: onBlocked },
  ];
  render(
    <>
      <button type="button">elsewhere</button>
      <ContextMenu place={place} label="menu" actions={actions} onClose={onClose} />
    </>,
  );
}

beforeEach(() => vi.clearAllMocks());

describe("context menu", () => {
  it("does what is chosen, then closes", async () => {
    open();
    await userEvent.click(item(/first/));
    expect(onFirst).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalled();
  });

  it("says why an action cannot be used, and stays open", async () => {
    open();
    expect(item(/second/)).toHaveAttribute("aria-disabled", "true");
    expect(item(/second/)).toHaveTextContent("not now");
    await userEvent.click(item(/second/));
    expect(onBlocked).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("obeys the keyboard, and Escape does nothing else than closing", async () => {
    window.addEventListener("keydown", onEscape, { once: true });
    open();
    await userEvent.keyboard("{ArrowUp}");
    expect(item(/second/)).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(item(/first/)).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
    expect(onEscape).not.toHaveBeenCalled();
  });

  it("closes when the user goes elsewhere or moves the view", async () => {
    open();
    fireEvent.pointerDown(item(/first/));
    fireEvent.wheel(item(/first/));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.wheel(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(document.body);
    expect(onClose).toHaveBeenCalledTimes(2);
    await userEvent.tab();
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("stays inside the window", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 200, 80));
    open({ x: window.innerWidth - 10, y: window.innerHeight - 10 });
    expect(screen.getByRole("menu").style.transform).toBe(
      `translate(${window.innerWidth - 206}px, ${window.innerHeight - 90}px)`,
    );
    vi.restoreAllMocks();
  });
});
