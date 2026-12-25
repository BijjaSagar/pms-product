/** Minimal SVG charts using theme tokens. No charting dependency. */

export function BarChart({
  data,
  height = 168,
  label,
  format = String,
}: {
  data: { label: string; value: number; highlight?: boolean }[];
  height?: number;
  label: string;
  /** How a value is written above its bar. */
  format?: (value: number) => string;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div role="img" aria-label={label} className="w-full">
      <div className="flex items-end gap-2" style={{ height: `${height + 38}px` }}>
        {data.map((d) => (
          <div key={d.label} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
            <span className={`tnum text-label font-medium ${d.highlight ? 'text-primary' : 'text-ink-secondary'}`}>{format(d.value)}</span>
            <div
              className="w-full max-w-[52px] rounded-t-md"
              title={`${d.label}: ${format(d.value)}`}
              style={{
                height: `${Math.max(8, (d.value / max) * height)}px`,
                background: d.highlight ? 'var(--color-primary)' : 'color-mix(in srgb, var(--color-ink) 16%, var(--color-surface))',
              }}
            />
            <span className="w-full truncate text-center text-label font-medium text-ink-secondary">
              {d.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DonutChart({
  slices,
  size = 148,
  label,
}: {
  slices: { label: string; value: number; color: string }[];
  size?: number;
  label: string;
}) {
  const total = slices.reduce((s, x) => s + x.value, 0) || 1;
  const R = 54;
  const C = 2 * Math.PI * R;
  const offsets: number[] = [];
  slices.reduce((acc, s) => {
    offsets.push(acc);
    return acc + s.value;
  }, 0);
  return (
    <div className="flex flex-col items-center gap-2 sm:flex-row sm:flex-wrap">
      <div className="relative flex-none">
        <svg width={size} height={size} viewBox="0 0 140 140" role="img" aria-label={label} className="h-auto w-full max-w-[180px] sm:max-w-none">
          <circle cx="70" cy="70" r={R} fill="none" stroke="var(--color-divider)" strokeWidth="18" />
          {slices.map((s, idx) => {
            const frac = s.value / total;
            const dash = `${Math.max(0, frac * C - 2.5)} ${C}`;
            const rot = -90 + (offsets[idx] / total) * 360;
            return (
              <circle
                key={s.label}
                cx="70"
                cy="70"
                r={R}
                fill="none"
                stroke={s.color}
                strokeWidth="18"
                strokeDasharray={dash}
                transform={`rotate(${rot} 70 70)`}
                strokeLinecap="butt"
              />
            );
          })}
          <text x="70" y="67" textAnchor="middle" fontSize="16" fontWeight="600" fill="var(--color-ink)">
            {total}
          </text>
          <text x="70" y="84" textAnchor="middle" fontSize="12" fill="var(--color-ink-secondary)">
            Total
          </text>
        </svg>
      </div>
      <ul className="grid w-full min-w-0 flex-1 grid-cols-1 gap-3 xs:grid-cols-2 sm:grid-cols-1 lg:grid-cols-2 xl:grid-cols-1">
        {slices.map((s) => (
          <li
            key={s.label}
            className="flex items-center justify-between gap-2 border-b border-hairline py-2 text-label"
          >
            <span className="flex min-w-0 items-center gap-2 text-ink-secondary">
              <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: s.color }} aria-hidden="true" />
              <span className="truncate font-medium">{s.label}</span>
            </span>
            <span className="tnum flex-none font-semibold text-ink">
              {s.value}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
