import { isRoomCode } from '@mh-tabletop/platform';
import { Button } from '@mh-tabletop/ui';
import { useNavigate } from '@tanstack/react-router';
import { useId, useState } from 'react';

/** Turns a typed code or a pasted invite link into a room code, or `null`. */
export function parseCode(input: string): string | null {
  const hash = input.lastIndexOf('#');
  const raw = hash >= 0 ? input.slice(hash + 1) : input;
  const code = raw.replace(/[\s-]/g, '').toUpperCase();
  return isRoomCode(code) ? code : null;
}

export function JoinBox() {
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);
  const errorId = useId();
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const code = parseCode(value);
        if (code === null) {
          setInvalid(true);
          return;
        }
        void navigate({ to: '/play', hash: code });
      }}
    >
      <div className="flex gap-2">
        <input
          aria-label="Table code or link"
          aria-invalid={invalid}
          aria-describedby={invalid ? errorId : undefined}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setInvalid(false);
          }}
          placeholder="Table code"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-ink/20 bg-black/25 px-3 tracking-[0.2em] text-ink uppercase placeholder:tracking-normal placeholder:text-ink-muted placeholder:normal-case focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none"
        />
        <Button type="submit">Join</Button>
      </div>
      {invalid ? (
        <p id={errorId} role="alert" className="text-sm text-[#ffb4a2]">
          That doesn’t look like a table code.
        </p>
      ) : null}
    </form>
  );
}
