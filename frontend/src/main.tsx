import "./index.css";
import "./i18n";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app/App";
import { Splash } from "./app/Splash";
import { followEngine } from "./lib/engine/connection";
import { applyPreferences } from "./lib/preferences/apply";
import { keepPreferencesSaved, loadPreferences } from "./lib/preferences/sync";
import { keepProjectSaved } from "./lib/project/sync";

// Set by the launcher. Forgotten at once: reloading the page is not a start.
const justStarted = window.location.hash === "#start";
if (justStarted) history.replaceState(null, "", window.location.pathname);

keepProjectSaved(); // first: it follows the engine
followEngine();
await loadPreferences(); // before the first display, so that no text or colour changes under the eyes
applyPreferences();
keepPreferencesSaved();

const queryClient = new QueryClient({
  // The engine is on this PC: never wait for a network, and never hide a failure behind retries.
  defaultOptions: {
    queries: { networkMode: "always", retry: false },
    mutations: { networkMode: "always" },
  },
});

const root = document.getElementById("root");
if (!root) throw new Error("missing #root");

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
      {justStarted && <Splash />}
    </QueryClientProvider>
  </StrictMode>,
);
