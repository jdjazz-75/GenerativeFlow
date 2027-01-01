interface FactsProps {
  facts: Record<string, string>;
  /** Each value at the end of the line of its name, for short numbers. */
  inline?: boolean;
}

/** Names and values, that can be copied. */
export function Facts({ facts, inline = false }: FactsProps) {
  return (
    <dl className={`select-text ${inline ? "space-y-1" : "space-y-2"}`}>
      {Object.entries(facts).map(([name, value]) => (
        <div key={name} className={inline ? "flex items-baseline justify-between gap-3" : undefined}>
          <dt className={inline ? "text-muted" : "text-xs text-muted"}>{name}</dt>
          <dd className={inline ? "shrink-0 tabular-nums" : "wrap-anywhere"}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
