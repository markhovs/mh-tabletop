declare module 'vitest/browser' {
  interface BrowserCommands {
    /** Turns the browser's prefers-reduced-motion on or off. */
    reducedMotion(on: boolean): Promise<void>;
  }
}

export {};
