# Names, texts and numbers

Everything in this folder can be changed without knowing the rules' code. Nothing else in the game repeats a name or a number from here, so one change shows everywhere.

| File             | What it holds                                                                       |
| ---------------- | ----------------------------------------------------------------------------------- |
| `game.ts`        | The title and the line under it                                                     |
| `cards.ts`       | Each card: its name, its text, how far a weapon reaches, and its copies in the deck |
| `characters.ts`  | Each character: name, ability text and lives                                        |
| `events.ts`      | Each event of the expansion: its name and its text                                  |
| `roles.ts`       | The roles, what they are after, and how many are dealt                              |
| `weapon.ts`      | The weapon everyone starts with: its name and how far it reaches                    |
| `signs.ts`       | What the sign above your hand says, its buttons, and the hints under a card         |
| `story.ts`       | The lines of the table log, and who won and why                                     |
| `how-to-play.ts` | The rules sheet. Cards, characters and roles are listed under it by themselves      |
| `table.ts`       | The other words on the table, most of them for screen readers                       |
| `messages.ts`    | What players are told when a move isn't allowed                                     |

- The word before each entry (`dodge`, `two-flips`) is how the rules find it. Change what is inside the entry, not that word.
- `text` only describes a card or an ability. Changing it doesn't change what the card does.
- `copies` lists one value and suit per card in the deck, such as `'10♣'`. Add or remove entries to change how many there are. The suits matter: some cards flip the top of the deck and look at them.
- Numbers that change how a running game plays, such as lives, ranges or copies, also need a higher `version` in `src/rules.ts`. Tables that are in the middle of a game then end it cleanly.

What the host can choose for a game, and how it is worded, is in `src/options.ts`.

## Pictures

They are in `src/art`, one file each, named after the entry they belong to: `cards/dodge.svg`, `characters/two-flips.svg`, `roles/sheriff.svg`, and the events in `events`. `back.svg` is the back of every card, and `room` holds the saloon for wide screens and for upright phones. To change a picture, replace its file. SVG, PNG and WebP all work, as long as there is only one file per name.

- Cards, characters and roles are 240 wide and 200 high. Narrow cards cut off the sides, so keep what matters in the middle.
- They are shown as small as 40 pixels wide: a clear outline matters more than detail.
- The paper shows through behind a card's drawing, so leave the background empty. The colours are ink `#21160f`, paper `#dfc796`, red `#b3301f`, blue `#4d7f86`, amber `#d8912b`, green `#6f8040` and rose `#c8694a`.
- Keep each file under 150 kB, and use only pictures you made or may use.

## Checking your change

Run `npx vitest run --project shootout` afterwards. A mistake fails with the name of the entry to look at. The full deck is written down in `content.test.ts`, so a change you make on purpose goes there as well.
