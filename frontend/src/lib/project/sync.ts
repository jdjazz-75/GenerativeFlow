import { api, ApiError, type OpenProject } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";

import { areSameStudies, NO_HISTORY, useProject } from "./projectStore";

/** Counted from the first change, not from the last one: someone may write for minutes. */
export const SAVE_DELAY_MS = 1000;
export const RETRY_DELAY_MS = 2000;
const READ_AGAIN_MS = 1000;

const state = () => useProject.getState();
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let sending: Promise<void> | null = null;
let reading = 0;

/** Send what is not on the disk yet, and wait for it. Rejects when it could not be saved. */
export async function saveNow(): Promise<void> {
  while (sending || state().unsaved) {
    sending ??= send().finally(() => {
      sending = null;
    });
    await sending;
  }
}

async function send() {
  const sent = state().opened;
  if (!sent) return;
  try {
    const saved = await api.saveContent({ project_id: sent.id, revision: sent.revision, content: sent.content });
    useProject.setState(({ opened }) => {
      if (opened?.id !== saved.id) return {}; // another project was opened meanwhile
      const { content } = opened;
      return { opened: { ...saved, content }, unsaved: content !== sent.content, saveError: null };
    });
  } catch (error) {
    if (error instanceof ApiError && error.code === "project_changed") {
      useProject.setState({ unsaved: false, saveError: null }); // what the engine has is more recent
      void readProject();
    } else {
      const saveError = error instanceof ApiError ? error : new ApiError("internal_error");
      useProject.setState({ saveError });
    }
    throw error;
  }
}

/** Ask the engine which project is open, until it answers. */
export async function readProject(): Promise<void> {
  const turn = ++reading;
  while (turn === reading) {
    try {
      const answer = await api.readProject();
      await sending?.catch(() => undefined); // this answer may already hold what is being sent
      if (turn === reading) adopt(answer);
      return;
    } catch {
      await wait(READ_AGAIN_MS);
    }
  }
}

function adopt(answer: OpenProject | null) {
  const { opened } = state();
  // Undoing over the work of another tab would erase it. And on a part whose unit was corrected, the
  // previous studies have obstacles of the wrong size.
  const isSamePart = answer !== null && opened?.id === answer.id && opened.part_id === answer.part_id;
  // The echo of our own changes: what was written since stays.
  if (answer && opened?.id === answer.id && answer.revision <= opened.revision) {
    // The revision is the one of the content: the rest, such as the name, may have changed.
    const { content, revision } = opened;
    useProject.setState({ opened: { ...answer, content, revision }, ...(isSamePart ? {} : NO_HISTORY) });
    return;
  }
  const goesOn = isSamePart && areSameStudies(answer.content, opened.content);
  useProject.setState({ opened: answer, unsaved: false, saveError: null, ...(goesOn ? {} : NO_HISTORY) });
}

/** Follow the open project and save every change, until the returned function is called. */
export function keepProjectSaved(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const plan = () => {
    timer ??= setTimeout(() => void save(), state().saveError ? RETRY_DELAY_MS : SAVE_DELAY_MS);
  };
  const save = async () => {
    await saveNow().catch(() => undefined); // told by the status bar
    timer = undefined;
    if (state().unsaved) plan();
  };
  // A hidden page may be about to close.
  const onVisibilityChange = () => {
    if (document.visibilityState === "hidden") saveNow().catch(() => undefined);
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  const stopFollowing = [
    useProject.subscribe(({ unsaved }) => {
      if (unsaved) plan();
    }),
    useEngine.subscribe(({ instanceId, projectRevision }, previous) => {
      if (instanceId !== previous.instanceId || projectRevision !== previous.projectRevision) void readProject();
    }),
  ];
  return () => {
    clearTimeout(timer);
    reading += 1;
    document.removeEventListener("visibilitychange", onVisibilityChange);
    for (const stop of stopFollowing) stop();
  };
}
