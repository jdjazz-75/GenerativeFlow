import type { MeshRange } from "@/lib/api/client";

/** Number of the range that holds a triangle. Ranges follow each other without any gap. */
export function rangeOfTriangle(ranges: readonly MeshRange[], triangle: number): number | null {
  let low = 0;
  let high = ranges.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const range = ranges[middle];
    if (!range) return null;
    if (triangle < range.first_triangle) high = middle - 1;
    else if (triangle >= range.first_triangle + range.triangle_count) low = middle + 1;
    else return middle;
  }
  return null;
}
