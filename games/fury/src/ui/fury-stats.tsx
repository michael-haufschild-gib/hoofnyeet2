/** One labelled figure on a record sheet. */
export interface FuryStat {
  label: string;
  value: string | number;
}

function shown(value: string | number) {
  return typeof value === 'number' ? value.toLocaleString('en-US') : value;
}

/** A row of labelled figures, used by the title and the results card. */
export function FuryStats({ stats }: { stats: FuryStat[] }) {
  return (
    <dl className="fury-records">
      {stats.map((stat) => (
        <div key={stat.label}>
          <dt>{stat.label}</dt>
          <dd>{shown(stat.value)}</dd>
        </div>
      ))}
    </dl>
  );
}
