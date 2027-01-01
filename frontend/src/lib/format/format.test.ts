import { describe, expect, it } from "vitest";

import {
  formatDateTime,
  formatDeviation,
  formatExact,
  formatForInput,
  formatGraduation,
  formatResult,
  formatSignificant,
  formatSize,
  formatVolume,
  parseNumber,
} from ".";

/** Narrow spaces depend on the version of the browser. */
const plain = (text: string) => text.replace(/\s/g, " ");

describe("dates", () => {
  it("are written as the language does, at the time of this PC", () => {
    const noon = new Date(2026, 11, 30, 17, 5).toISOString();
    expect(plain(formatDateTime(noon, "fr"))).toBe("30 déc. 2026, 17:05");
    expect(plain(formatDateTime(noon, "en"))).toBe("Dec 30, 2026, 5:05 PM");
  });
});

describe("measures", () => {
  it("writes a size to the micrometre, without useless zeros", () => {
    const size = [50, 25.4, 0.1234567];
    expect(formatSize(size, "fr")).toBe("50 × 25,4 × 0,123");
    expect(formatSize(size, "en")).toBe("50 × 25.4 × 0.123");
    expect(plain(formatSize([2000, 1000, 49.9999999], "fr"))).toBe("2 000 × 1 000 × 50");
  });

  it.each([
    [58_123.456, "58,123", "58.123"],
    [1_000_000_000, "1 000 000", "1,000,000"],
    [123_456_789, "123 457", "123,457"],
    [0.03, "0,00003", "0.00003"],
    [1000, "1", "1"],
  ])("writes %d mm³ in cm³ with five useful digits", (mm3, french, english) => {
    expect(plain(formatVolume(mm3, "fr"))).toBe(french);
    expect(formatVolume(mm3, "en")).toBe(english);
  });
});

describe("values compared with others", () => {
  it.each([
    [3.36012, "3,36"],
    [30.1387, "30,14"],
    [0.1875, "0,1875"],
    [1200.00001, "1 200"],
  ])("%d keeps four useful digits", (value, french) => {
    expect(plain(formatSignificant(value, "fr", 4))).toBe(french);
  });

  it.each([
    [12.3456, "12,3", "12.3"],
    [0.000412345, "0,000412", "0.000412"],
    [1234.5, "1 230", "1,230"],
    [2, "2", "2"],
    [-9.996, "-10", "-10"],
    [-0, "0", "0"],
  ])("a result of %d has three useful digits, without misleading zeros", (value, french, english) => {
    expect(plain(formatResult(value, "fr"))).toBe(french);
    expect(formatResult(value, "en")).toBe(english);
  });

  it.each([
    [1.358, [1.358, 1.0185, 0.679, 0.3395, 0], ["1,36", "1,02", "0,68", "0,34", "0"]],
    [11.44, [11.44, 5.72, 0, -5.72, -11.44], ["11,4", "5,7", "0", "-5,7", "-11,4"]],
    [1234.5, [1234.5, 617.25, -0], ["1 230", "620", "0"]],
    [0.000412, [0.000412, 0.000206], ["0,000412", "0,000206"]],
    [0, [0], ["0"]],
  ])("the graduations of a scale that ends at %d are as precise as its end", (strongest, values, french) => {
    expect(values.map((value) => plain(formatGraduation(value, strongest, "fr")))).toEqual(french);
  });

  it.each([
    [-1.0954, "-1,1 %", "-1.1%"],
    [0.354, "+0,35 %", "+0.35%"],
    [-0.0001, "0 %", "0%"],
  ])("a difference of %d %% has a sign, unless there is none", (percent, french, english) => {
    expect(plain(formatDeviation(percent, "fr"))).toBe(french);
    expect(formatDeviation(percent, "en")).toBe(english);
  });
});

describe("numbers typed by the user", () => {
  it.each([1.24, 3000, 0.35, 1e-7, 1.5e21, 0.1 + 0.2])("%d comes back unchanged from its field", (value) => {
    expect(parseNumber(formatForInput(value, "fr"))).toBe(value);
    expect(parseNumber(formatForInput(value, "en"))).toBe(value);
  });

  it("are shown with all their digits", () => {
    expect(plain(formatExact(3100.5, "fr"))).toBe("3 100,5");
    expect(formatExact(1.23456789, "en")).toBe("1.23456789");
  });
});
