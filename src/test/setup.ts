import "@testing-library/jest-dom";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

// O Node 26 traz um localStorage próprio, sem métodos quando não recebe arquivo, que tampa o do jsdom.
// Nos testes, um armazenamento em memória com a mesma interface.
if (typeof globalThis.localStorage?.clear !== "function") {
  const dados = new Map<string, string>();
  const memoria: Storage = {
    get length() { return dados.size; },
    clear: () => dados.clear(),
    getItem: (k) => (dados.has(k) ? (dados.get(k) as string) : null),
    key: (i) => [...dados.keys()][i] ?? null,
    removeItem: (k) => void dados.delete(k),
    setItem: (k, v) => void dados.set(k, String(v)),
  };
  Object.defineProperty(globalThis, "localStorage", { value: memoria, configurable: true });
  if (typeof window !== "undefined") Object.defineProperty(window, "localStorage", { value: memoria, configurable: true });
}
