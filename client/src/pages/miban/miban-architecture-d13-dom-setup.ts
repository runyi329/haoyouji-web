import { Window } from "/home/ubuntu/miban-platform-phase1-validation-20261128/E-tools/node_modules/happy-dom/lib/index.js";
const browser = new Window({ url: "https://miban-d13-test.invalid/", width: 390, height: 844 });
for (const key of ["window", "document", "navigator", "HTMLElement", "HTMLInputElement", "HTMLTextAreaElement", "HTMLSelectElement", "Event", "MouseEvent", "Node", "MutationObserver"] as const) {
  Object.defineProperty(globalThis, key, { value: key === "window" ? browser : browser[key], configurable: true, writable: true });
}
Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", { value: true, configurable: true, writable: true });
