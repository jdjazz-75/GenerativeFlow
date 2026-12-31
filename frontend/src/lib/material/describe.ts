import type { TFunction } from "i18next";

import type { Language } from "@/i18n";
import type { Material } from "@/lib/api/client";
import { formatExact } from "@/lib/format";

import type { Field } from "./limits";

/** One value of a material, with its unit: `3 000 MPa`. */
export const describeValue = (t: TFunction, material: Material, field: Field, language: Language) =>
  t(`materials.fields.${field}.value`, { value: formatExact(material[field], language) });
