import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import i18next from "i18next";
import { afterEach, describe, expect, it } from "vitest";

import "@/i18n";
import { useViewer } from "@/viewer/viewerStore";

import { StatusBar } from "./StatusBar";

afterEach(() => act(() => i18next.changeLanguage("fr")));

describe("the status bar", () => {
  it("writes the step of the grid as the language does", async () => {
    act(() => useViewer.getState().setGridSpacing(1000));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <StatusBar working />
      </QueryClientProvider>,
    );
    expect(screen.getByText(/^Grille : 1\s000 mm$/)).toBeVisible();
    await act(() => i18next.changeLanguage("en"));
    expect(screen.getByText("Grid: 1,000 mm")).toBeVisible();
  });
});
