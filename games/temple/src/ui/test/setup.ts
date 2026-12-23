import './setup.css';

import { themeStyle } from '@mh-tabletop/ui/theme';

import { theme } from '../../theme';

// The table is styled the way the app styles it: Tailwind, the platform's tokens, this game's theme.
for (const [name, value] of Object.entries(themeStyle(theme))) {
  document.documentElement.style.setProperty(name, value);
}
