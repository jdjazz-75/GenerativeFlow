import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "@/i18n";

import { Splash, SPLASH_MS } from "./Splash";

const image = () => screen.queryByRole("img");
const screenOf = (element: HTMLElement | null) => element?.parentElement as HTMLElement;
const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
/** Transparent, and out of the way of the mouse. */
const LEAVING = ["opacity-0", "pointer-events-none"];

beforeEach(() => {
  vi.useFakeTimers();
  render(<Splash />);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("splash screen", () => {
  it("stays five seconds once its image is there, then fades out", () => {
    wait(3000); // the image is slow to come: this time does not count
    fireEvent.load(image() as HTMLElement);
    wait(SPLASH_MS - 1);
    expect(screenOf(image())).not.toHaveClass(...LEAVING);
    wait(1);
    expect(screenOf(image())).toHaveClass(...LEAVING);
    fireEvent.transitionEnd(screenOf(image()));
    expect(image()).toBeNull();
    expect(SPLASH_MS).toBe(5000);
  });

  it.each([
    ["a click", () => fireEvent.pointerDown(screenOf(image()))],
    ["a key", () => fireEvent.keyDown(document.body, { key: "Escape" })],
  ])("leaves at once on %s", (_, act) => {
    fireEvent.load(image() as HTMLElement);
    act();
    expect(screenOf(image())).toHaveClass(...LEAVING);
  });

  it("does not hold back the application when its image is missing", () => {
    fireEvent.error(image() as HTMLElement);
    expect(image()).toBeNull();
  });
});
