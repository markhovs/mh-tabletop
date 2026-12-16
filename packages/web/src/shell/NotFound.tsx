import { HomeLink } from './HomeLink';
import { Notice } from './Notice';

/** Any address the app doesn't know. */
export function NotFound() {
  return (
    <Notice title="Nothing here" actions={<HomeLink />}>
      This table doesn't exist, or the link is incomplete.
    </Notice>
  );
}
