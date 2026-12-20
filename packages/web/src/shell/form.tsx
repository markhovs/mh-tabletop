import { LIMITS } from '@mh-tabletop/platform';
import { type ReactNode, type Ref, useId } from 'react';

const control =
  'min-h-11 rounded-xl border border-ink/20 px-3 text-ink focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none disabled:opacity-50';

/** What a control means, under it. */
const Hint = ({ id, children }: { id: string; children: string }) => (
  <p id={id} className="text-sm text-ink-muted">
    {children}
  </p>
);

/** The id of a control's hint. */
export const hintOf = (id: string) => `${id}-hint`;

/** A labelled form control; `children` receives the id to put on the control. */
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string | undefined;
  children: (id: string) => ReactNode;
}) {
  const id = `field-${label.toLowerCase().replace(/\W+/g, '-')}`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink-muted">
        {label}
      </label>
      {children(id)}
      {hint === undefined ? null : <Hint id={hintOf(id)}>{hint}</Hint>}
    </div>
  );
}

/** The player's display name, as the platform limits it. */
export function NameInput({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange(value: string): void;
}) {
  return (
    <input
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      maxLength={LIMITS.nameMax}
      autoComplete="nickname"
      className={`${control} bg-black/25`}
    />
  );
}

/** A table's password. Shown as typed: it is read out to friends, not kept from them. */
export function PasswordInput({
  id,
  value,
  onChange,
  disabled = false,
  describedBy,
  ref,
}: {
  id: string;
  value: string;
  onChange(value: string): void;
  disabled?: boolean;
  /** What says what is wrong with it. */
  describedBy?: string | undefined;
  ref?: Ref<HTMLInputElement> | undefined;
}) {
  return (
    <input
      ref={ref}
      id={id}
      value={value}
      disabled={disabled}
      aria-describedby={describedBy}
      onChange={(event) => onChange(event.target.value)}
      maxLength={LIMITS.passwordMax}
      autoComplete="off"
      autoCapitalize="none"
      spellCheck={false}
      className={`${control} bg-black/25`}
    />
  );
}

export function Select({
  id,
  value,
  onChange,
  options,
  disabled = false,
  describedBy,
}: {
  id: string;
  value: string;
  onChange(value: string): void;
  options: ReadonlyArray<readonly [string, string]>;
  disabled?: boolean;
  describedBy?: string | undefined;
}) {
  return (
    <select
      id={id}
      value={value}
      disabled={disabled}
      aria-describedby={describedBy}
      onChange={(event) => onChange(event.target.value)}
      className={`${control} bg-felt-3`}
    >
      {options.map(([v, text]) => (
        <option key={v} value={v}>
          {text}
        </option>
      ))}
    </select>
  );
}

/** An on/off choice; the whole line is the target. */
export function Toggle({
  label,
  hint,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  hint?: string | undefined;
  checked: boolean;
  onChange(checked: boolean): void;
  disabled?: boolean;
}) {
  const hintId = useId();
  return (
    <div>
      <label className="flex min-h-11 items-center justify-between gap-4 text-sm font-semibold text-ink-muted has-disabled:opacity-50">
        {label}
        <input
          type="checkbox"
          aria-describedby={hint === undefined ? undefined : hintId}
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          className="size-6 accent-accent focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none"
        />
      </label>
      {hint === undefined ? null : <Hint id={hintId}>{hint}</Hint>}
    </div>
  );
}

/** A raised panel on the felt, for forms and notices. */
export function Panel({ children }: { children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5 rounded-3xl border border-ink/10 bg-black/25 p-5 shadow-[0_20px_50px_rgb(0_0_0/0.35)] backdrop-blur-sm">
      {children}
    </section>
  );
}

/** A page column with room for the notch and home bar. */
export function Page({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 px-safe pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      {children}
    </main>
  );
}
