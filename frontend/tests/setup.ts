import '@testing-library/jest-dom';

// Node 25+ ships a built-in `localStorage`/`sessionStorage` global that is
// undefined unless Node runs with --localstorage-file. Vitest's jsdom env won't
// overwrite a global that already exists, so tests saw `localStorage ===
// undefined`. Put jsdom's real Storage back.
const dom = (globalThis as unknown as { jsdom?: { window: Window } }).jsdom;
if (dom) {
  for (const key of ['localStorage', 'sessionStorage'] as const) {
    if (!globalThis[key]) {
      Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true });
    }
  }
}
