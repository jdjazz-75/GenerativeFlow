import "@testing-library/jest-dom/vitest";

import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";

// jsdom does not know modal dialogs. What the browser adds (focus kept inside, rest of the page
// out of reach) is checked by the journeys in Edge.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
};

// The first search in a file is slow. On a busy PC, it can take longer than the usual second.
configure({ asyncUtilTimeout: 4000 });

afterEach(cleanup);
