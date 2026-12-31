import { describe, expect, it } from "vitest";

import { forceText, fromNewtons, toNewtons, typedForce } from "./force";
import { given } from "./numberInput";

describe("the unit of a force", () => {
  it("10 kg and 98.1 N are exactly the same force", () => {
    expect(toNewtons(10, "kg")).toBe(98.1);
    expect(typedForce("10", "kg").value).toBe(typedForce("98,1", "N").value);
    expect(fromNewtons(98.1, "kg")).toBe(10);
  });

  it.each([0.1, 0.3, 1, 2.5, 7, 12.75, 33.3, 250, 101_936.7])("%d kg comes back from newtons", (value) => {
    expect(fromNewtons(toNewtons(value, "kg"), "kg")).toBe(value);
  });
});

describe("the field of a force", () => {
  it("shows the same force in the other unit, without changing it", () => {
    const force = { ...given(32.7), unit: null };
    expect(forceText(force, "kg", "fr")).toBe("3,333333");
    expect(forceText(force, "N", "fr")).toBe("32,7");
    expect(force.value).toBe(32.7);
  });

  it("keeps what is typed as it is typed, until the unit changes", () => {
    const force = typedForce("10,", "kg");
    expect(forceText(force, "kg", "fr")).toBe("10,");
    expect(forceText(force, "N", "fr")).toBe("98,1");
    expect(forceText(force, "N", "en")).toBe("98.1");
    expect(force.value).toBe(98.1);
  });

  it("keeps a text that is not a number, to correct it", () => {
    expect(forceText(typedForce("dix", "kg"), "N", "fr")).toBe("dix");
    expect(forceText({ typed: null, unit: null, value: null }, "kg", "fr")).toBe("");
  });
});
