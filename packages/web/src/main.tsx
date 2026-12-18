import '@fontsource-variable/fraunces';
import '@fontsource-variable/inter';
import './styles.css';

import { gameNightTheme, themeStyle } from '@mh-tabletop/ui/theme';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { router } from './router';
import { reloadOnStaleBuild } from './stale-build';

reloadOnStaleBuild({
  target: window,
  storage: sessionStorage,
  reload: () => location.reload(),
  now: () => Date.now(),
});

for (const [name, value] of Object.entries(themeStyle(gameNightTheme))) {
  document.documentElement.style.setProperty(name, value);
}

const root = document.getElementById('root');
if (root === null) throw new Error('The page has no #root element.');
createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
