import './setup.css';
// Loaded on demand in the app. Until it is there nothing flies, so tests wait for it.
import '../primitives/features';

import { gameNightTheme, themeStyle } from '../theme';

for (const [name, value] of Object.entries(themeStyle(gameNightTheme))) {
  document.documentElement.style.setProperty(name, value);
}
