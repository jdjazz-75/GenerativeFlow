import { beforeEach, describe, expect, it, vi } from "vitest";

import { api, ApiError, type Job } from "@/lib/api/client";

import { useEngine } from "./engineStore";
import { mayInterrupt, useInterruption } from "./interruption";

const analysis: Job = {
  id: "1",
  kind: "analyse",
  status: "running",
  progress: 0.4,
  stage: "solving",
  result: null,
  error: null,
};
const question = () => useInterruption.getState();
const jobIs = (job: Job | null) => useEngine.setState({ job });
const cancel = vi.spyOn(api, "cancelJob");

/** The answer, if there is one already. */
async function answerOf(asked: Promise<boolean>) {
  return Promise.race([asked, new Promise((resolve) => setTimeout(resolve, 0, "waiting"))]);
}

beforeEach(() => {
  cancel.mockReset().mockResolvedValue({ ...analysis, status: "cancelling" });
  useEngine.setState({ ...useEngine.getInitialState(), status: "ready", instanceId: "a", job: analysis });
  useInterruption.setState(useInterruption.getInitialState(), true);
});

describe("an action that stops the analysis", () => {
  it.each<[string, Job | null]>([
    ["nothing runs", null],
    ["the last analysis has ended", { ...analysis, status: "succeeded" }],
    ["something else runs, that the engine protects by itself", { ...analysis, kind: "verify" }],
  ])("goes on without a question when %s", async (_, job) => {
    jobIs(job);
    await expect(mayInterrupt("close")).resolves.toBe(true);
    expect(question().asked).toBeNull();
  });

  it("waits for the answer, then gives up", async () => {
    const asked = mayInterrupt("close");
    expect(question().asked).toBe("close");
    expect(await answerOf(asked)).toBe("waiting");
    question().keep();
    await expect(asked).resolves.toBe(false);
    expect(question().asked).toBeNull();
    expect(cancel).not.toHaveBeenCalled();
  });

  it("goes on once the analysis has really stopped", async () => {
    const asked = mayInterrupt("import");
    await question().stop();
    expect(cancel).toHaveBeenCalledExactlyOnceWith("1");
    expect(question()).toMatchObject({ asked: "import", isStopping: true });
    jobIs({ ...analysis, status: "cancelling" });
    expect(await answerOf(asked)).toBe("waiting");
    jobIs({ ...analysis, status: "cancelled" });
    await expect(asked).resolves.toBe(true);
    expect(question().asked).toBeNull();
  });

  it("is forgotten when the analysis ends by itself: nothing is lost any more, and the page must not jump", async () => {
    const asked = mayInterrupt("close");
    jobIs({ ...analysis, status: "succeeded" });
    await expect(asked).resolves.toBe(false);
    expect(question().asked).toBeNull();
  });

  it("goes on if the analysis ended just before it was stopped", async () => {
    const asked = mayInterrupt("close");
    const stopped = question().stop();
    jobIs({ ...analysis, status: "succeeded" });
    await stopped;
    await expect(asked).resolves.toBe(true);
  });

  it("says why the analysis could not be stopped, and can be tried again", async () => {
    cancel.mockRejectedValueOnce(new ApiError("engine_unreachable"));
    const asked = mayInterrupt("close");
    await question().stop();
    expect(question()).toMatchObject({ asked: "close", isStopping: false, error: { code: "engine_unreachable" } });
    expect(await answerOf(asked)).toBe("waiting");
    await question().stop();
    expect(question()).toMatchObject({ isStopping: true, error: null });
  });

  it("takes the place of the one before", async () => {
    const first = mayInterrupt("close");
    const second = mayInterrupt("import");
    await expect(first).resolves.toBe(false);
    expect(question().asked).toBe("import");
    expect(await answerOf(second)).toBe("waiting");
  });
});
