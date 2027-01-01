import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import i18next from "@/i18n";

import { Legend, type LegendContent } from "./Legend";

const stress: LegendContent = {
  field: "stress",
  scale: { low: 0, high: 12.3456 },
  beyond: { low: null, high: null },
  caseName: null,
  factor: null,
  isOutdated: false,
};
const show = (changes: Partial<LegendContent> = {}) => render(<Legend {...stress} {...changes} />);
const legend = () => screen.getByRole("region", { name: /^(Légende|Legend)$/ });
const graduations = () => within(legend()).getAllByRole("listitem").map((item) => item.textContent);

afterEach(() => i18next.changeLanguage("fr"));

describe("the legend", () => {
  it("gives the field, its unit and its graduations, the strongest first", () => {
    show();
    expect(legend()).toHaveTextContent("Contrainte (von Mises)");
    expect(legend()).toHaveTextContent("MPa");
    expect(graduations()).toEqual(["12,3", "9,3", "6,2", "3,1", "0"]);
    expect(legend()).not.toHaveTextContent("Au-delà");
  });

  it("names the case when there are several", () => {
    show({ caseName: "Choc latéral" });
    expect(legend()).toHaveTextContent("Choc latéral");
  });

  it("does not let an outdated result pass for a current one", () => {
    show();
    expect(legend()).not.toHaveTextContent("Analyse périmée");
    cleanup();
    show({ isOutdated: true });
    expect(legend()).toHaveTextContent("Analyse périmée");
  });

  it("writes both directions in words, around zero", () => {
    show({ field: "pull", scale: { low: -4, high: 4 } });
    expect(graduations()).toEqual(["4", "2", "0", "-2", "-4"]);
    expect(legend().textContent).toMatch(/Étirée \(traction\).*Comprimée \(compression\)/);
  });

  it("says what goes beyond the scale, and that it cannot be trusted", () => {
    show({ beyond: { low: null, high: 45.678 } });
    expect(legend()).toHaveTextContent(/Au-delà de l'échelle : jusqu'à 45,7 MPa.*Peu fiable/);
  });

  it("gives both sides when both are beyond", () => {
    show({ field: "pull", scale: { low: -4, high: 4 }, beyond: { low: -9, high: 8 } });
    expect(legend()).toHaveTextContent("jusqu'à 8 MPa et -9 MPa");
  });

  it("has a single graduation where nothing moves", () => {
    show({ field: "displacement", scale: { low: 0, high: 0 } });
    expect(graduations()).toEqual(["0"]);
    expect(legend()).toHaveTextContent("mm");
  });

  it("follows the language", async () => {
    await i18next.changeLanguage("en");
    show({ beyond: { low: null, high: 1234.5 } });
    expect(graduations()[0]).toBe("12.3");
    expect(legend()).toHaveTextContent("Beyond the scale: up to 1,230 MPa");
  });
});
