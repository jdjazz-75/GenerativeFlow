import { describe, expect, it } from "vitest";

import en from "./en.json";
import fr from "./fr.json";

function flatten(value: unknown, prefix = ""): Map<string, string> {
  if (typeof value === "string") return new Map([[prefix, value]]);
  return new Map(
    Object.entries(value as object).flatMap(([key, child]) => [
      ...flatten(child, prefix ? `${prefix}.${key}` : key),
    ]),
  );
}

const placeholders = (text: string) => [...text.matchAll(/{{\s*(\w+)/g)].map((match) => match[1]).sort();

describe("translations", () => {
  const french = flatten(fr);
  const english = flatten(en);

  it("have the same keys in both languages", () => {
    expect([...english.keys()].sort()).toEqual([...french.keys()].sort());
  });

  it("have no empty text", () => {
    const empty = [...french, ...english].filter(([, text]) => text.trim() === "").map(([key]) => key);
    expect(empty).toEqual([]);
  });

  it("insert the same parameters", () => {
    for (const [key, text] of french) {
      expect(placeholders(english.get(key) ?? ""), key).toEqual(placeholders(text));
    }
  });
});
