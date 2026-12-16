// Component tests run with the app's own stylesheet and default theme, as the app does.
import '../styles.css';

import { gameNightTheme, themeStyle } from '@mh-tabletop/ui/theme';

for (const [name, value] of Object.entries(themeStyle(gameNightTheme))) {
  document.documentElement.style.setProperty(name, value);
}
