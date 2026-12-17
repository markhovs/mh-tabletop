// Component tests run with the app's own stylesheet and default theme, as the app does.
import '../styles.css';

import { gameNightTheme, themeStyle } from '@mh-tabletop/ui/theme';
import { server } from 'vitest/browser';

for (const [name, value] of Object.entries(themeStyle(gameNightTheme))) {
  document.documentElement.style.setProperty(name, value);
}

// Playwright's WebKit crashes in these tests, though not in the app itself, when
// one test after another fades between screens. Without the fade, screens just swap.
if (server.browser === 'webkit') {
  Object.defineProperty(document, 'startViewTransition', { value: undefined });
}
