import { createRequire } from "node:module";
import { webcrypto } from "node:crypto";
const require = createRequire("/home/ubuntu/miban-platform-phase1-validation-20261128/E-tools/package.json");
const { Window } = require("happy-dom");
const window = new Window({ url: "https://d39.test.local/", settings: { disableCSSFileLoading: true, disableJavaScriptFileLoading: true, disableIframePageLoading: true } });
for (const name of ["window", "document", "navigator", "location", "history", "HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLImageElement", "HTMLButtonElement", "HTMLCanvasElement", "HTMLAnchorElement", "Element", "DocumentFragment", "Event", "MouseEvent", "KeyboardEvent", "PointerEvent", "Node", "NodeFilter", "MutationObserver", "CustomEvent", "getComputedStyle"]) {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: name === "window" ? window : window[name] });
}
Object.defineProperty(globalThis, "crypto", { configurable: true, value: webcrypto });
Object.defineProperty(globalThis, "addEventListener", { configurable: true, value: window.addEventListener.bind(window) });
Object.defineProperty(globalThis, "removeEventListener", { configurable: true, value: window.removeEventListener.bind(window) });
Object.defineProperty(globalThis, "requestAnimationFrame", { configurable: true, value: window.requestAnimationFrame.bind(window) });
Object.defineProperty(globalThis, "cancelAnimationFrame", { configurable: true, value: window.cancelAnimationFrame.bind(window) });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
