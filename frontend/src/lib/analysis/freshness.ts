import { hashKey } from "@tanstack/react-query";

import type { Load, Study } from "@/lib/api/client";

const ordered = (faces: readonly number[]) => [...faces].sort((one, other) => one - other);

/** As texts in alphabetical order: two lists with the same items become equal. */
const unordered = (items: readonly unknown[]) => items.map((item) => hashKey([item])).sort();

const pushOf = ({ faces, force_n, direction }: Load) => ({ faces: ordered(faces), force_n, direction });

/** What the result depends on. See specs/005-analyse-statique/data-model.md. */
const inputsOf = ({ material, supports, load_cases }: Study) =>
  hashKey([
    material.young_modulus_mpa,
    material.poisson_ratio,
    unordered(supports.map(({ faces, kind }) => ({ faces: ordered(faces), kind }))),
    unordered(load_cases.map(({ id, loads }) => ({ id, loads: unordered(loads.map(pushOf)) }))),
  ]);

/** The study has changed since it was analysed, on something that counts. */
export const isOutdated = (analysed: Study, current: Study) => inputsOf(analysed) !== inputsOf(current);
