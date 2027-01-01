import { useTranslation } from "react-i18next";

import type { Language } from "@/i18n";
import type { Part, WallReport } from "@/lib/api/client";
import { formatResult } from "@/lib/format";
import type { Bend } from "@/viewer/valueGeometry";

import { SurfaceMark } from "./SurfaceMark";

const STRAIGHT: Bend = { value: 0 };

/** Where the part is too thin for the chosen quality. */
export function WallMark({ part, wall }: { part: Part; wall: WallReport }) {
  const { t, i18n } = useTranslation();
  const { thinnest_mm, place, outwards } = wall;
  if (thinnest_mm === null || !place || !outwards) return null;
  return (
    <SurfaceMark
      partId={part.id}
      radius={Math.hypot(...part.size_mm) / 2}
      at={place}
      outwards={outwards}
      moves={[0, 0, 0]}
      bend={STRAIGHT}
    >
      {t("solve.marks.wall", { value: formatResult(thinnest_mm, i18n.language as Language) })}
    </SurfaceMark>
  );
}
