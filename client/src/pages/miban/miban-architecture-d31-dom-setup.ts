// This file is D31-test-only and never imported by application code.
import { Window } from "/home/ubuntu/miban-platform-phase1-validation-20261128/E-tools/node_modules/happy-dom/lib/index.js";
const window = new Window({ url: "http://d31-offline.invalid" });
for (const key of ["window", "document", "navigator", "HTMLElement", "HTMLInputElement", "HTMLButtonElement", "Event", "MouseEvent", "Node", "Element", "MutationObserver", "getComputedStyle"]) {
  Object.defineProperty(globalThis, key, { configurable: true, value: key === "window" ? window : (window as any)[key] });
}
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
