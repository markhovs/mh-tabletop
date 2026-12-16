/** History, newest last. */
export function Log({
  entries,
}: {
  entries: ReadonlyArray<{ id: string; text: string }>;
}) {
  if (entries.length === 0) return <p className="text-ink-muted">Nothing yet.</p>;
  return (
    <ol className="flex flex-col gap-1.5">
      {entries.map((entry) => (
        <li key={entry.id}>{entry.text}</li>
      ))}
    </ol>
  );
}
