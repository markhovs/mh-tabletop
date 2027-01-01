export type OptionValue = string | number | boolean;

interface Choosable {
  key: string;
  label: string;
  /** What it means, in a short sentence, where the label alone doesn't say. */
  hint?: string;
}

/** Something about a game the host may choose before it starts. */
export type GameOption = Choosable &
  (
    | {
        kind: 'choice';
        choices: ReadonlyArray<{ value: string | number; label: string }>;
        default: string | number;
      }
    | { kind: 'toggle'; default: boolean }
  );

/** What was chosen, by option key. An option that isn't there has its default. */
export type GameOptions = Readonly<Record<string, OptionValue>>;

/** The values a list of options can take, read from the list itself. */
export type OptionsOf<T extends readonly GameOption[]> = {
  readonly [O in T[number] as O['key']]: O extends {
    kind: 'choice';
    choices: ReadonlyArray<{ value: infer V }>;
  }
    ? V
    : boolean;
};

const allows = (option: GameOption, value: unknown): value is OptionValue =>
  option.kind === 'toggle'
    ? typeof value === 'boolean'
    : option.choices.some((choice) => choice.value === value);

/** The value an option has in `given`, or its default when that is missing or not on offer. */
export function optionValue(option: GameOption, given: GameOptions): OptionValue {
  const value = Object.hasOwn(given, option.key) ? given[option.key] : undefined;
  return allows(option, value) ? value : option.default;
}

/** Every option of a game with the value it has in `given`. */
export function readOptions<const T extends readonly GameOption[]>(
  list: T,
  given: GameOptions,
): OptionsOf<T> {
  return Object.fromEntries(
    list.map((option) => [option.key, optionValue(option, given)]),
  ) as OptionsOf<T>;
}

/** The options given that the game offers: the very same object when it offers all of them. */
export function knownOptions(
  list: readonly GameOption[],
  given: GameOptions,
): GameOptions {
  if (optionsAllowed(list, given)) return given;
  return Object.fromEntries(
    Object.entries(given).filter(([key, value]) =>
      optionsAllowed(list, { [key]: value }),
    ),
  );
}

/** True when every value given belongs to an option of the game that offers it. */
export function optionsAllowed(list: readonly GameOption[], given: GameOptions): boolean {
  return Object.entries(given).every(([key, value]) => {
    const option = list.find((o) => o.key === key);
    return option !== undefined && allows(option, value);
  });
}
