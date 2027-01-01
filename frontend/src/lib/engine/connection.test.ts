import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { EngineEvent, Job } from "@/lib/api/client";

import { followEngine, RETRY_MS, SILENCE_MS } from "./connection";
import { useEngine } from "./engineStore";

class FakeSource {
  onmessage: EventSource["onmessage"] = null;
  onerror: EventSource["onerror"] = null;
  close = vi.fn();

  send(event: EngineEvent) {
    this.onmessage?.call(this as never, { data: JSON.stringify(event) } as MessageEvent);
  }

  fail() {
    this.onerror?.call(this as never, new Event("error"));
  }
}

const running: Job = {
  id: "1",
  kind: "demo",
  status: "running",
  progress: 0.4,
  stage: "counting",
  result: null,
  error: null,
};

describe("followEngine", () => {
  let sources: FakeSource[];
  let stop: () => void;
  const engine = () => useEngine.getState();
  const latest = () => {
    const source = sources.at(-1);
    if (!source) throw new Error("no connection");
    return source;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    useEngine.setState(useEngine.getInitialState());
    sources = [];
    stop = followEngine(() => {
      const source = new FakeSource();
      sources.push(source);
      return source;
    });
  });

  afterEach(() => {
    stop();
    vi.useRealTimers();
  });

  it("is ready at the first message", () => {
    expect(engine().status).toBe("connecting");
    latest().send({ instance_id: "a", model_revision: 3, project_revision: 0, analysis_revision: 0, job: running });
    expect(engine().modelRevision).toBe(3);
    expect(engine()).toMatchObject({ status: "ready", job: running });
  });

  it("notices a broken connection at once and reconnects alone", () => {
    latest().send({ instance_id: "a", model_revision: 0, project_revision: 0, analysis_revision: 0, job: null });
    latest().fail();
    expect(engine().status).toBe("lost");
    expect(sources[0]?.close).toHaveBeenCalled();

    vi.advanceTimersByTime(RETRY_MS);
    latest().fail(); // still stopped
    expect(engine().status).toBe("lost");
    vi.advanceTimersByTime(RETRY_MS);
    latest().send({ instance_id: "a", model_revision: 0, project_revision: 0, analysis_revision: 0, job: null });
    expect(sources).toHaveLength(3);
    expect(engine().status).toBe("ready");
  });

  it("notices a silent engine, but not a quiet one", () => {
    for (let i = 0; i < 10; i++) {
      latest().send({ instance_id: "a", model_revision: 0, project_revision: 0, analysis_revision: 0, job: null });
      vi.advanceTimersByTime(1000);
    }
    expect(engine().status).toBe("ready");
    vi.advanceTimersByTime(SILENCE_MS);
    expect(engine().status).toBe("lost");
    expect(sources[0]?.close).toHaveBeenCalled();
  });

  it("stops for good when asked", () => {
    stop();
    vi.advanceTimersByTime(60_000);
    expect(sources).toHaveLength(1);
  });

  const restart = (job: Job | null) => {
    latest().send({ instance_id: "a", model_revision: 0, project_revision: 0, analysis_revision: 0, job });
    latest().fail();
    vi.advanceTimersByTime(RETRY_MS);
    latest().send({ instance_id: "b", model_revision: 0, project_revision: 0, analysis_revision: 0, job: null });
  };

  it("says that a job was lost when the engine restarted", () => {
    restart(running);
    expect(engine()).toMatchObject({ job: null, jobWasLost: true });
    latest().send({ instance_id: "b", model_revision: 0, project_revision: 0, analysis_revision: 0, job: null });
    expect(engine().jobWasLost).toBe(true);
    latest().send({ instance_id: "b", model_revision: 0, project_revision: 0, analysis_revision: 0, job: { ...running, id: "2" } });
    expect(engine().jobWasLost).toBe(false);
  });

  it("does not regret a finished job, nor a job that survived the interruption", () => {
    restart({ ...running, status: "succeeded", progress: 1 });
    expect(engine().jobWasLost).toBe(false);
    latest().send({ instance_id: "b", model_revision: 0, project_revision: 0, analysis_revision: 0, job: running });
    latest().fail();
    vi.advanceTimersByTime(RETRY_MS);
    latest().send({ instance_id: "b", model_revision: 0, project_revision: 0, analysis_revision: 0, job: running });
    expect(engine()).toMatchObject({ job: running, jobWasLost: false });
  });
});
