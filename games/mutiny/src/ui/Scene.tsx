import type { StageSize } from '@mh-tabletop/ui';
import { type RefObject, useRef, useState } from 'react';

import { hatch, podArt } from '../art';
import { RULES } from '../content/acts';
import { crew } from '../content/crew';
import { doing, type Names, says } from '../content/words';
import { flightOf, lengthOf, PACE } from '../pace';
import type { Happening } from '../types';
import { CrewCard } from './CrewCard';
import { Beam, Blast, Flying, FlyingCells, Pulse, Trade } from './Effects';
import type { Places, Point } from './layout';
import s from './scene.module.css';
import { hear } from './sound/play';
import type { Shown } from './staging';
import { type Run, useScript } from './use-script';

const RED = '#ff6a55';
const GOLD = '#ffcf8a';

export interface SceneProps<What> {
  what: What;
  places: Places;
  stage: StageSize;
  /** How wide your own cards are; what flies goes by it. */
  card: number;
  names: Names;
  /** Where someone sits. */
  spot(id: string): Point;
  /** What shakes in a blast. */
  world: RefObject<HTMLElement | null>;
  /** Tells what is going on, in a line; only aloud where a hologram says it too. */
  say(text: string, aloud?: boolean): void;
  /** Part of what this changes is on the table already. */
  land(part: keyof Shown): void;
  done(): void;
}

type Of<T extends Happening['type']> = SceneProps<Extract<Happening, { type: T }>>;

/** Shows one thing that happens, from start to end. */
export function Scene({ what, ...rest }: SceneProps<Happening>) {
  switch (what.type) {
    case 'dealt':
      return <DealtScene what={what} {...rest} />;
    case 'act':
      return <ActScene what={what} {...rest} />;
    case 'challenge':
      return <ChallengeScene what={what} {...rest} />;
    case 'proof':
      return <ProofScene what={what} {...rest} />;
    case 'block':
      return <BlockScene what={what} {...rest} />;
    case 'blocked':
      return <BlockedScene what={what} {...rest} />;
    case 'refund':
    case 'gain':
    case 'stolen':
      return <CellsScene what={what} {...rest} />;
    case 'draw':
    case 'exchanged':
      return <ExchangeScene what={what} {...rest} />;
    case 'lost':
      return what.why === 'airlock' ? (
        <AirlockScene what={what} {...rest} />
      ) : (
        <LostScene what={what} {...rest} />
      );
    case 'out':
      return <OutScene what={what} {...rest} />;
    case 'won':
      return <Pause what={what} {...rest} />;
  }
}

function DealtScene({ what, names, say, land, done }: Of<'dealt'>) {
  useScript(({ at }) => {
    hear('card');
    land('cards');
    land('hand');
    say(names.playing ? says.dealt : says.dealtAll);
    at(lengthOf(what), done);
  });
  return null;
}

function Pause({ what, done }: Of<'won'>) {
  useScript(({ at }) => at(lengthOf(what), done));
  return null;
}

/** What it costs is paid; then a hologram stands up, or a beam says what is done. */
function ActScene(props: Of<'act'>) {
  const { what, places, card, names, spot, say, land, done } = props;
  const { act, by, at: target, paid } = what;
  const { who } = RULES[act];
  const [said, setSaid] = useState(false);
  useScript(({ at }) => {
    const from = flightOf(paid);
    if (paid > 0) {
      hear('pay');
      land('cells');
      say(says.pays(names, by, paid));
    }
    at(from, () => {
      setSaid(true);
      say(doing(names, what), who !== null);
    });
    if (who !== null) {
      at(from + PACE.beam, () => {
        hear(who);
        land('claims');
      });
    }
    at(lengthOf(what), done);
  });
  const { table, bank, holo } = places;
  const colour = who === null ? (act === 'airlock' ? RED : GOLD) : crew[who].colour;
  return (
    <>
      {paid > 0 ? (
        <FlyingCells from={spot(by)} to={bank} count={paid} size={card * 0.42} />
      ) : null}
      {said ? (
        <>
          <Beam
            from={spot(by)}
            to={who === null ? (target === null ? bank : spot(target)) : table}
            colour={colour}
          />
          {who === null ? null : (
            <Pulse at={table} colour={colour} size={holo.width * 0.62} />
          )}
        </>
      ) : null}
    </>
  );
}

const front = ({ holo }: Places): Point => ({ x: holo.x, y: holo.y - holo.width * 0.62 });

function ChallengeScene({ what, places, names, spot, say, done }: Of<'challenge'>) {
  useScript(({ at }) => {
    hear('challenge');
    say(says.challenges(names, what.by, what.of));
    at(lengthOf(what), done);
  });
  return <Beam from={spot(what.by)} to={front(places)} colour={RED} time={600} />;
}

/** The hologram itself shows how it ends; here are the word for it and what follows. */
function ProofScene({ what, places, card, names, spot, say, land, done }: Of<'proof'>) {
  const [found, setFound] = useState<'scan' | 'found' | 'swap'>('scan');
  const { of, who, shown } = what;
  useScript(({ at }) => {
    hear('scan');
    say('');
    at(PACE.scan, () => {
      hear(shown ? 'solid' : 'static');
      setFound('found');
      say(says.proves(names, of, who, shown), true);
    });
    if (shown) {
      at(PACE.scan + PACE.solid, () => {
        setFound('swap');
        hear('exchange');
        say(says.swaps(names, of, who));
        land('claims');
        land('hand');
      });
    }
    at(lengthOf(what), done);
  });
  const { holo } = places;
  return (
    <>
      {found === 'scan' ? null : (
        <Verdict
          at={{ x: holo.x, y: holo.y }}
          text={shown ? says.true : says.bluff}
          colour={shown ? crew[who].colour : RED}
          time={shown ? 1_700 : PACE.tear - 60}
        />
      )}
      {found !== 'scan' && shown ? (
        <>
          <Pulse at={places.table} colour="#fff" size={holo.width * 0.62} />
          <Pulse at={places.table} colour={crew[who].colour} size={holo.width * 0.62} />
        </>
      ) : null}
      {found === 'swap' ? (
        <Trade
          player={spot(of)}
          deck={places.deck}
          size={card * 0.62}
          ways={['out', 'in']}
        />
      ) : null}
    </>
  );
}

function Verdict({
  at,
  text,
  colour,
  time,
}: {
  at: Point;
  text: string;
  colour: string;
  time: number;
}) {
  const word = useRef<HTMLParagraphElement>(null);
  useScript(({ calm, move }) => {
    // Without movement it is there for as long as it matters.
    if (calm) return;
    move(
      word.current,
      [
        { opacity: 0, scale: 1.7 },
        { opacity: 1, scale: 1, offset: 0.16 },
        { opacity: 1, offset: 0.8 },
        { opacity: 0 },
      ],
      { duration: time, fill: 'both' },
    );
  });
  return (
    <p ref={word} className={s.verdict} style={{ left: at.x, top: at.y, color: colour }}>
      {text}
    </p>
  );
}

function BlockScene({ what, places, names, spot, say, land, done }: Of<'block'>) {
  const { colour } = crew[what.who];
  useScript(({ at }) => {
    hear('block');
    say(says.stops(names, what.by, what.who), true);
    at(PACE.beam, () => {
      hear(what.who);
      land('claims');
    });
    at(lengthOf(what), done);
  });
  return (
    <>
      <Beam from={spot(what.by)} to={places.table} colour={colour} />
      <Pulse at={places.table} colour={colour} size={places.holo.width * 0.62} />
    </>
  );
}

function BlockedScene({ what, places, spot, say, land, done }: Of<'blocked'>) {
  const repaired = what.act === 'sabotage';
  useScript(({ at }) => {
    if (repaired) hear('repair');
    say(repaired ? says.repaired : says.blocked);
    at(PACE.stopped - 400, () => land('claims'));
    at(lengthOf(what), done);
  });
  return repaired && what.at !== null ? (
    <Pulse
      at={spot(what.at)}
      colour={crew.engineer.colour}
      size={places.holo.width * 0.62}
    />
  ) : null;
}

function CellsScene(props: Of<'refund' | 'gain' | 'stolen'>) {
  const { what, places, card, names, spot, say, land, done } = props;
  const [from, to] =
    what.type === 'stolen'
      ? [spot(what.from), spot(what.by)]
      : [places.bank, spot(what.to)];
  useScript(({ at }) => {
    land('claims');
    if (what.type === 'stolen') {
      hear('steal');
      say(says.steals(names, what.by, what.from, what.cells));
    } else if (what.type === 'refund') {
      say(says.refund(names, what.to));
    } else {
      if (what.cells === 2) hear('supply');
      say(says.gains(names, what.to, what.cells));
    }
    at(flightOf(what.cells), () => land('cells'));
    at(lengthOf(what), done);
  });
  return <FlyingCells from={from} to={to} count={what.cells} size={card * 0.42} />;
}

function ExchangeScene(props: Of<'draw' | 'exchanged'>) {
  const { what, places, card, names, spot, say, land, done } = props;
  const draws = what.type === 'draw';
  useScript(({ at }) => {
    hear('exchange');
    land('claims');
    land('hand');
    say(draws ? says.draws(names, what.by) : says.returns(names, what.by));
    at(lengthOf(what), done);
  });
  return (
    <Trade
      player={spot(what.by)}
      deck={places.deck}
      size={card * 0.62}
      ways={draws ? ['in', 'in'] : ['out', 'out']}
    />
  );
}

const to = ({ x, y }: Point) => `${x}px ${y}px`;

/** How wide a card is that everyone is to see. */
const shownCard = ({ shape }: Places) => ({ large: 190, slim: 128, short: 104 })[shape];

const shake = (run: Run, world: Element | null, far: number, duration: number) => {
  if (run.calm) return;
  run.move(
    world,
    [
      { transform: 'none' },
      { transform: `translate(${far}px, ${-far}px)` },
      { transform: `translate(${-far}px, ${far * 0.6}px)` },
      { transform: `translate(${far * 0.5}px, ${far * 0.7}px)` },
      { transform: 'none' },
    ],
    { duration },
  );
};

/** Someone's card is turned over for all to see, crossed out, and goes back. */
function LostScene(props: Of<'lost'>) {
  const { what, places, stage, names, spot, world, say, land, done } = props;
  const { of, who, why } = what;
  const [part, setPart] = useState<'fuse' | 'blast' | 'show' | 'crossed'>(
    why === 'sabotage' ? 'fuse' : 'show',
  );
  const card = useRef<HTMLDivElement>(null);
  const from = why === 'sabotage' ? PACE.fuse + PACE.blast : 0;
  useScript((run) => {
    const { at, move } = run;
    if (why === 'sabotage') {
      land('claims');
      hear('fuse');
      say(says.hits(names, of));
      at(PACE.fuse, () => {
        hear('blast');
        setPart('blast');
        shake(run, world.current, 7, 420);
      });
    }
    const home = { translate: to(spot(of)) };
    const middle = {
      translate: to(front(places)),
      scale: 1,
      opacity: 1,
      transform: 'none',
    };
    at(from, () => {
      setPart('show');
      hear('lost');
      land('cards');
      land('hand');
      say(says.loses(names, of, who));
      move(
        card.current,
        [{ ...home, scale: 0.4, opacity: 1, transform: 'rotateY(180deg)' }, middle],
        {
          duration: 520,
          easing: 'ease',
          fill: 'forwards',
        },
      );
    });
    const crossed = from + PACE.show;
    at(crossed, () => setPart('crossed'));
    at(crossed + PACE.cross, () =>
      move(card.current, [middle, { ...home, scale: 0.35, opacity: 0.4 }], {
        duration: PACE.back - 10,
        easing: 'ease',
        fill: 'forwards',
      }),
    );
    at(lengthOf(what), done);
  });
  return (
    <>
      {part === 'fuse' ? (
        <i className={s.fuse} style={{ left: spot(of).x, top: spot(of).y }} />
      ) : null}
      {part === 'blast' ? <Blast at={spot(of)} stage={stage} /> : null}
      <Flying ref={card} width={shownCard(places)}>
        <CrewCard who={who} lost={part === 'crossed'} />
      </Flying>
    </>
  );
}

/** Stars behind the airlock: where each is, and how bright. */
const STARS = Array.from({ length: 40 }, (_, i) => ({
  left: `${(i * 61.8) % 100}%`,
  top: `${(i * 38.2 + (i % 7) * 11) % 100}%`,
  opacity: 0.3 + ((i * 7) % 10) / 14,
}));

/** The alarm goes, the airlock opens, and a crew member goes out of it. */
function AirlockScene(props: Of<'lost'>) {
  const { what, places, stage, spot, world, say, land, done } = props;
  const { of, who } = what;
  const door = useRef<HTMLDivElement>(null);
  const left = useRef<HTMLImageElement>(null);
  const right = useRef<HTMLImageElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [alarm, setAlarm] = useState(true);
  const size = Math.min(
    places.shape === 'large' ? 440 : stage.width * 0.8,
    stage.height * 0.5,
  );
  const middle = { x: places.holo.x, y: Math.max(size / 2 + 8, front(places).y) };
  useScript((run) => {
    const { at, move } = run;
    const { come, card: shows, open, suck, shut, still, go } = PACE.hatch;
    const slide = (from: number, until: number, duration: number) => {
      for (const [leaf, way] of [
        [left.current, -1],
        [right.current, 1],
      ] as const) {
        move(
          leaf,
          [
            { transform: `translateX(${way * from}%)` },
            { transform: `translateX(${way * until}%)` },
          ],
          { duration, easing: 'cubic-bezier(0.6, 0, 0.3, 1)', fill: 'forwards' },
        );
      }
    };
    hear('alarm');
    move(
      door.current,
      [
        { opacity: 0, scale: 0.7 },
        { opacity: 1, scale: 1 },
      ],
      { duration: come - 80, fill: 'both' },
    );
    const before = { translate: to(middle), scale: 0.9, opacity: 1, rotate: '0deg' };
    at(come, () => {
      hear('lost');
      land('cards');
      land('hand');
      say(says.ejected(who));
      move(card.current, [{ translate: to(spot(of)), scale: 0.4, opacity: 1 }, before], {
        duration: 560,
        easing: 'ease',
        fill: 'forwards',
      });
    });
    const opens = come + shows;
    at(opens, () => {
      hear('hatch');
      slide(0, 38, open + 60);
    });
    at(opens + open, () => {
      hear('vacuum');
      move(
        card.current,
        [
          before,
          {
            translate: to({ x: middle.x + size * 0.02, y: middle.y }),
            scale: 0.5,
            opacity: 1,
            rotate: '40deg',
            offset: 0.55,
          },
          {
            translate: to({ x: middle.x + size * 0.06, y: middle.y + size * 0.05 }),
            scale: 0.02,
            opacity: 0,
            rotate: '260deg',
          },
        ],
        { duration: 1000, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)', fill: 'forwards' },
      );
    });
    const shuts = opens + open + suck;
    at(shuts, () => slide(38, 0, shut + 20));
    at(shuts + shut, () => {
      hear('shut');
      setAlarm(false);
      shake(run, world.current, 5, 260);
    });
    at(shuts + shut + still, () =>
      move(
        door.current,
        [
          { opacity: 1, scale: 1 },
          { opacity: 0, scale: 0.85 },
        ],
        { duration: go - 10, fill: 'forwards' },
      ),
    );
    at(lengthOf(what), done);
  });
  return (
    <>
      {alarm ? <div className={s.alarm} data-ambient /> : null}
      <div
        ref={door}
        className={s.hatch}
        style={{ left: middle.x, top: middle.y, width: size }}
      >
        <div className={s.hole}>
          {STARS.map((star) => (
            <i key={star.left} style={star} />
          ))}
        </div>
        <div className={s.leaves}>
          <img ref={left} src={hatch.left} alt="" draggable={false} />
          <img ref={right} src={hatch.right} alt="" draggable={false} />
        </div>
        <img src={hatch.ring} alt="" draggable={false} className={s.ring} />
      </div>
      <Flying ref={card} width={shownCard(places)}>
        <CrewCard who={who} />
      </Flying>
    </>
  );
}

/** Someone without crew leaves in a pod, out through the window. */
function OutScene(props: Of<'out'>) {
  const { what, places, card, names, spot, say, land, done } = props;
  const pod = useRef<HTMLDivElement>(null);
  const [paid, setPaid] = useState(false);
  const home = spot(what.who);
  useScript(({ at, move }) => {
    land('cells');
    say(says.out(names, what.who));
    const starts = flightOf(what.cells);
    at(starts, () => {
      setPaid(true);
      hear('pod');
      const { window: far } = places;
      // The pod is drawn flying up and a little to the right.
      const way = (Math.atan2(far.y - home.y, far.x - home.x) * 180) / Math.PI + 90 - 29;
      move(
        pod.current,
        [
          { translate: to(home), scale: 0.2, rotate: `${way}deg`, opacity: 0 },
          {
            translate: to({ x: home.x, y: home.y - 14 }),
            scale: 1.1,
            rotate: `${way}deg`,
            opacity: 1,
            offset: 0.2,
          },
          {
            translate: to({ x: (home.x + far.x) / 2, y: (home.y + far.y) / 2 - 20 }),
            scale: 0.7,
            rotate: `${way + 8}deg`,
            opacity: 1,
            offset: 0.6,
          },
          {
            translate: to({ x: far.x - 20, y: far.y - 14 }),
            scale: 0.03,
            rotate: `${way + 22}deg`,
            opacity: 1,
          },
        ],
        {
          duration: PACE.pod - 50,
          easing: 'cubic-bezier(0.4, 0, 0.5, 1)',
          fill: 'both',
        },
      );
    });
    at(lengthOf(what), done);
  });
  return (
    <>
      {what.cells > 0 && !paid ? (
        <FlyingCells from={home} to={places.bank} count={what.cells} size={card * 0.42} />
      ) : null}
      <Flying ref={pod} width={places.shape === 'large' ? 150 : 92}>
        <img src={podArt} alt="" draggable={false} className={s.pod} />
      </Flying>
    </>
  );
}
