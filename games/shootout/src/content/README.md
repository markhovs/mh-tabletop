# Names, texts and numbers

Everything in this folder can be changed without knowing the rules' code. Nothing else in the game repeats a name or a number from here, so one change shows everywhere.

| File            | What it holds                                                                       |
| --------------- | ----------------------------------------------------------------------------------- |
| `game.ts`       | The title and the line under it                                                     |
| `cards.ts`      | Each card: its name, its text, how far a weapon reaches, and its copies in the deck |
| `characters.ts` | Each character: name, ability text and lives                                        |
| `roles.ts`      | The roles, what they are after, and how many are dealt                              |
| `messages.ts`   | What players are told when a move isn't allowed                                     |

- The word before each entry (`dodge`, `two-draws`) is how the rules find it. Change what is inside the entry, not that word.
- `text` only describes a card or an ability. Changing it doesn't change what the card does.
- `copies` lists one value and suit per card in the deck, such as `'10♣'`. Add or remove entries to change how many there are. The suits matter: some cards flip the top of the deck and look at them.
- Numbers that change how a running game plays, such as lives, ranges or copies, also need a higher `version` in `src/rules.ts`. Tables that are in the middle of a game then end it cleanly.

Run `npx vitest run --project shootout` afterwards. A mistake fails with the name of the entry to look at. The full deck is written down in `content.test.ts`, so a change you make on purpose goes there as well.
