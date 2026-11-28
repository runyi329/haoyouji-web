import { createRequire } from "node:module";
const require = createRequire("/home/ubuntu/miban-platform-phase1-validation-20261128/E-tools/package.json");
const { Window } = require("happy-dom");
const window = new Window({ url: "https://d37.test.local/" });
for (const name of ["window", "document", "navigator", "location", "history", "HTMLElement", "HTMLInputElement", "HTMLTextAreaElement", "HTMLButtonElement", "Element", "DocumentFragment", "Event", "CustomEvent", "MouseEvent", "KeyboardEvent", "Node", "NodeFilter", "MutationObserver", "getComputedStyle"]) {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: name === "window" ? window : window[name] });
}
Object.defineProperty(globalThis, "requestAnimationFrame", { configurable: true, value: window.requestAnimationFrame.bind(window) });
Object.defineProperty(globalThis, "cancelAnimationFrame", { configurable: true, value: window.cancelAnimationFrame.bind(window) });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
