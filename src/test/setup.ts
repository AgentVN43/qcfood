import { configure } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';

// Node 22+ declares `localStorage`/`sessionStorage` on globalThis (a getter that
// returns undefined unless `--localstorage-file` is passed). Vitest's jsdom
// environment therefore treats them as already-present Node globals and skips
// copying jsdom's own Storage over, leaving them undefined in tests. Re-attach
// jsdom's real (per-file) Storage so components using them work.
const jsdomWindow = (globalThis as { jsdom?: { window: Window } }).jsdom?.window;
for (const key of ['localStorage', 'sessionStorage'] as const) {
  if (globalThis[key]) continue;
  const storage = jsdomWindow?.[key];
  Object.defineProperty(globalThis, key, {
    value: storage ?? createMemoryStorage(),
    configurable: true,
    writable: true,
  });
}

/** Last-resort in-memory Storage when jsdom's own is unreachable. */
function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key: (index: number) => [...map.keys()][index] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  };
}

// jsdom does not implement object URLs; previews only need stable strings.
if (typeof URL.createObjectURL !== 'function') {
  let counter = 0;
  URL.createObjectURL = () => `blob:mock-${++counter}`;
  URL.revokeObjectURL = () => undefined;
}

// vaul/Radix drawers rely on these browser APIs that jsdom does not provide.
if (typeof window.matchMedia !== 'function') {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;
}

if (typeof window.ResizeObserver !== 'function') {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

if (!Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => undefined;
  Element.prototype.releasePointerCapture = () => undefined;
}
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => undefined;
}
// jsdom doesn't implement scrollTo; the layout calls it on route change.
Element.prototype.scrollTo = () => undefined;
window.scrollTo = () => undefined;

// jsdom returns `undefined` for `transform`; vaul calls `.match` on it during
// pointer release. Guarantee a string so the drawer's gesture math is a no-op.
const originalGetComputedStyle = window.getComputedStyle.bind(window);
window.getComputedStyle = ((element: Element, pseudo?: string | null) => {
  const style = originalGetComputedStyle(element, pseudo ?? undefined);
  return new Proxy(style, {
    get(target, prop, receiver) {
      if (prop === 'transform') return target.transform || 'none';
      const value = Reflect.get(target, prop, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}) as typeof window.getComputedStyle;

// Screens are fetched on first visit, and with the suite running in parallel
// that can pass the default second. Waiting longer changes no assertion.
configure({ asyncUtilTimeout: 5000 });
