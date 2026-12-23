// Component tests run with the app's own stylesheet and default theme, as the app does.
import '../styles.css';

import { gameNightTheme, themeStyle } from '@mh-tabletop/ui/theme';
import { afterEach } from 'vitest';
import { server } from 'vitest/browser';

for (const [name, value] of Object.entries(themeStyle(gameNightTheme))) {
  document.documentElement.style.setProperty(name, value);
}

// Playwright's WebKit crashes in these tests, though not in the app itself, when
// one test after another fades between screens. Without the fade, screens just swap.
if (server.browser === 'webkit') {
  Object.defineProperty(document, 'startViewTransition', { value: undefined });
}

// A window that changes size just before a fade starts makes the browser skip it. That
// harms nobody, but React reports it: so what comes after a test waits until it started.
afterEach(async () => {
  await document.activeViewTransition?.ready.catch(() => {});
});
