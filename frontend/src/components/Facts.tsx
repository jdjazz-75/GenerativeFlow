/** Names and values, that can be copied. */
export function Facts({ facts }: { facts: Record<string, string> }) {
  return (
    <dl className="space-y-2 select-text">
      {Object.entries(facts).map(([name, value]) => (
        <div key={name}>
          <dt className="text-xs text-muted">{name}</dt>
          <dd className="wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
