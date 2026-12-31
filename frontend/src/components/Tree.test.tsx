import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Eye, Lock } from "lucide-react";
import { expect, it, vi } from "vitest";

import { TreeGroup, TreeNote, TreeRow } from "./Tree";

const show = () => {
  const calls = { select: vi.fn(), edit: vi.fn(), remove: vi.fn(), hover: vi.fn(), menu: vi.fn(), hide: vi.fn() };
  render(
    <ul>
      <TreeGroup label="Fixations" expand="Déplier" collapse="Replier">
        <TreeRow
          icon={Lock}
          label="Fixation 1"
          detail="2 perçages"
          selected={false}
          actions={[{ icon: Eye, label: "Masquer", onClick: calls.hide }]}
          onSelect={calls.select}
          onEdit={calls.edit}
          onDelete={calls.remove}
          onHover={calls.hover}
          onMenu={calls.menu}
        />
        <TreeNote>Rien d'autre</TreeNote>
      </TreeGroup>
    </ul>,
  );
  return calls;
};
const row = () => screen.getByRole("button", { name: "Fixation 1 2 perçages" });

it("a row answers to the click, the double-click, the right button and the keyboard", async () => {
  const calls = show();
  const user = userEvent.setup();
  await user.click(row());
  expect(calls.select).toHaveBeenCalledOnce();
  expect(calls.edit).not.toHaveBeenCalled();
  await user.dblClick(row());
  expect(calls.edit).toHaveBeenCalledOnce();
  await user.pointer({ keys: "[MouseRight]", target: row() });
  expect(calls.menu).toHaveBeenCalledExactlyOnceWith({ x: 0, y: 0 });
  await user.keyboard("{Delete}");
  expect(calls.remove).toHaveBeenCalledOnce();
  expect(calls.hover).toHaveBeenCalledWith(true);
});

it("the buttons of a row do not choose it", async () => {
  const calls = show();
  await userEvent.click(screen.getByRole("button", { name: "Masquer" }));
  expect(calls.hide).toHaveBeenCalledOnce();
  expect(calls.select).not.toHaveBeenCalled();
});

it("a group closes and opens again", async () => {
  show();
  await userEvent.click(screen.getByRole("button", { name: "Replier" }));
  expect(screen.queryByRole("list", { name: "Fixations" })).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Déplier" }));
  expect(row()).toBeVisible();
});
