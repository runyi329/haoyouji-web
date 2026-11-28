import { Window } from "/home/ubuntu/miban-platform-phase1-validation-20261128/E-tools/node_modules/happy-dom/lib/index.js";
const browser = new Window({ url: "https://d17-test.invalid/", width: 390, height: 844 });
for (const key of ["window", "document", "navigator", "HTMLElement", "HTMLInputElement", "HTMLTextAreaElement", "Element", "Event", "MouseEvent", "Node", "MutationObserver"] as const) {
  const value = key === "window" ? browser : browser[key];
  Object.defineProperty(globalThis, key, { value, configurable: true });
}
Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", { value: true, configurable: true });
Object.defineProperty(globalThis, "fetch", { value: () => { throw new Error("D17_NETWORK_FORBIDDEN"); }, configurable: true });
