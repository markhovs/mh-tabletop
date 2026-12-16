import { Button } from '@mh-tabletop/ui';

import { HomeLink } from '../shell/HomeLink';
import { Notice } from '../shell/Notice';

/** The table can't be shown: say why, and offer what can be done. */
export function ClosedCard({
  reason,
  onTakeBack,
}: {
  reason: 'gone' | 'elsewhere' | 'left';
  onTakeBack(): void;
}) {
  switch (reason) {
    case 'elsewhere':
      return (
        <Notice
          title="This table is open somewhere else"
          actions={
            <>
              <Button onClick={onTakeBack}>Use it here</Button>
              <HomeLink />
            </>
          }
        >
          Your seat moved to another tab or device. Bring it back here to keep playing.
        </Notice>
      );
    case 'gone':
      return (
        <Notice title="This table has closed" actions={<HomeLink />}>
          Everyone has left, or the game ended a while ago.
        </Notice>
      );
    case 'left':
      return <Notice title="You left the table" actions={<HomeLink />} />;
  }
}
