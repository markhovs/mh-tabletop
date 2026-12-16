import { Button } from '@mh-tabletop/ui';

import { HomeLink } from './HomeLink';
import { Notice } from './Notice';

/** Anything that broke a whole screen: say so plainly and offer a way on. */
export function RootError() {
  return (
    <Notice
      title="Something went wrong"
      actions={
        <>
          <Button onClick={() => location.reload()}>Reload</Button>
          <HomeLink />
        </>
      }
    >
      Reloading usually fixes it. Your seats are kept.
    </Notice>
  );
}
