import { createRequire } from "node:module";
import { webcrypto } from "node:crypto";
const require = createRequire("/home/ubuntu/miban-platform-phase1-validation-20261128/E-tools/package.json");
const { Window } = require("happy-dom");
const window = new Window({ url: "https://d05.test.local/" });
for (const name of ["window", "document", "navigator", "location", "history", "HTMLElement", "HTMLInputElement", "HTMLTextAreaElement", "Event", "MouseEvent", "Node", "MutationObserver", "getComputedStyle"]) {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: name === "window" ? window : (window as any)[name] });
}
Object.defineProperty(globalThis, "addEventListener", { configurable: true, value: window.addEventListener.bind(window) });
Object.defineProperty(globalThis, "removeEventListener", { configurable: true, value: window.removeEventListener.bind(window) });
Object.defineProperty(globalThis, "crypto", { configurable: true, value: webcrypto });
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
