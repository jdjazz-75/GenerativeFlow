import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { usePanelKeys } from "./usePanelKeys";

const onConfirm = vi.fn();
const onCancel = vi.fn();
const onPress = vi.fn();
const pressed = () => screen.getByRole("button", { name: "Hole" });

function Panel({ asks = true }: { asks?: boolean }) {
  usePanelKeys(asks ? { onConfirm, onCancel } : { onCancel });
  return (
    <>
      <button type="button" onClick={onPress}>
        Hole
      </button>
      <textarea aria-label="Note" />
      <input aria-label="Force" />
    </>
  );
}

beforeEach(() => vi.clearAllMocks());

describe("the keys of a panel", () => {
  it("accepts with Enter and gives up with Escape, from a field or from nowhere", async () => {
    render(<Panel />);
    await userEvent.keyboard("{Enter}");
    await userEvent.type(screen.getByRole("textbox", { name: "Force" }), "10{Enter}");
    expect(onConfirm).toHaveBeenCalledTimes(2);
    await userEvent.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("accepts after a click on a button, which is not pressed again", async () => {
    render(<Panel />);
    await userEvent.click(pressed());
    await userEvent.keyboard("{Enter}");
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("presses the button that was reached with the keyboard", async () => {
    render(<Panel />);
    await userEvent.tab();
    expect(pressed()).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("leaves Enter to a text of several lines, and to a panel that asks for a real click", async () => {
    const { unmount } = render(<Panel />);
    await userEvent.type(screen.getByRole("textbox", { name: "Note" }), "a{Enter}b");
    expect(screen.getByRole("textbox", { name: "Note" })).toHaveValue("a\nb");
    expect(onConfirm).not.toHaveBeenCalled();
    unmount();
    render(<Panel asks={false} />);
    await userEvent.click(pressed());
    await userEvent.keyboard("{Enter}");
    expect(onPress).toHaveBeenCalledTimes(2);
  });
});
