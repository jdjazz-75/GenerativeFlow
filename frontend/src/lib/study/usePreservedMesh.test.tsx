import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";

import { api, type Study } from "@/lib/api/client";
import { examplePart as part } from "@/test/parts";
import { load, openStudy, region, simpleStudy, withLoads } from "@/test/studies";

import { usePreservedMesh } from "./usePreservedMesh";

const ask = vi.spyOn(api, "preservedMesh");

/** One triangle, in the format of the engine. */
function triangle() {
  const buffer = new ArrayBuffer(16 + 36 + 36 + 12);
  new Uint8Array(buffer).set(new TextEncoder().encode("GFM1"));
  new Uint32Array(buffer, 4, 3).set([3, 1, 0]);
  new Uint32Array(buffer, 88, 3).set([0, 1, 2]);
  return buffer;
}

function show(first: Study | null) {
  openStudy(simpleStudy);
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(({ study }: { study: Study | null }) => usePreservedMesh(part, study), {
    wrapper,
    initialProps: { study: first },
  });
}

beforeEach(() => {
  ask.mockReset().mockImplementation(() => Promise.resolve(triangle()));
});

it("asks for the matter of the study, and only again when it changes", async () => {
  const { result, rerender } = show(simpleStudy);
  expect(result.current).toBeNull();
  await waitFor(() => expect(result.current).not.toBeNull());
  expect(ask).toHaveBeenCalledExactlyOnceWith("part", [{ faces: [0, 4, 5], thickness_mm: 3 }], expect.anything());
  const first = result.current;
  expect(first?.index?.count).toBe(3);

  rerender({ study: { ...simpleStudy, ...withLoads({ ...load, force_n: 500 }) } });
  expect(result.current).toBe(first);
  rerender({ study: { ...simpleStudy, preserved: [region] } });
  expect(result.current).toBe(first); // until the next one is there
  await waitFor(() => expect(result.current).not.toBe(first));
  expect(ask).toHaveBeenCalledTimes(2);
});

it("never shows the matter of another study", async () => {
  const { result, rerender } = show(simpleStudy);
  await waitFor(() => expect(result.current).not.toBeNull());
  rerender({ study: { ...simpleStudy, id: "other", preserved: [region] } });
  expect(result.current).toBeNull();
  await waitFor(() => expect(result.current).not.toBeNull());
});

it("several changes in a row are one question", async () => {
  const { result, rerender } = show(simpleStudy);
  await waitFor(() => expect(result.current).not.toBeNull());
  const first = result.current;
  for (const thickness_mm of [4, 5, 6]) rerender({ study: { ...simpleStudy, preserved: [{ ...region, thickness_mm }] } });
  await waitFor(() => expect(result.current).not.toBe(first));
  expect(ask).toHaveBeenCalledTimes(2);
  expect(ask.mock.lastCall?.[1]).toContainEqual({ faces: [4, 5, 6], thickness_mm: 6 });
});

it("shows nothing, and asks nothing, when there is nothing to keep", async () => {
  const { result, rerender } = show(simpleStudy);
  await waitFor(() => expect(result.current).not.toBeNull());
  rerender({ study: { ...simpleStudy, supports: [], ...withLoads() } });
  expect(result.current).toBeNull();
  rerender({ study: null });
  expect(result.current).toBeNull();
  expect(ask).toHaveBeenCalledOnce();
});
