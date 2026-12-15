import './test-setup.css';

import { gameNightTheme, themeStyle } from './theme';

for (const [name, value] of Object.entries(themeStyle(gameNightTheme))) {
  document.documentElement.style.setProperty(name, value);
}
