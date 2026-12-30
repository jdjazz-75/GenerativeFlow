import { describe, expect, it } from "vitest";

import { formatDateTime, formatSize, formatVolume } from ".";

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
