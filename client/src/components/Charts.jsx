import { SEVERITIES, SEVERITY_LABELS, shortDate } from '../utils/format';

const SEV_COLORS = { SEV1: 'var(--sev1)', SEV2: 'var(--sev2)', SEV3: 'var(--sev3)', SEV4: 'var(--sev4)' };

/**
 * Grouped bar chart of incidents opened vs resolved per day.
 * Plain SVG: the bars are simple rectangles, so no chart library is needed.
 */
export function TrendChart({ trend }) {
  const W = 640;
  const H = 220;
  const pad = { top: 12, right: 8, bottom: 26, left: 28 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const max = Math.max(2, ...trend.flatMap((d) => [d.opened, d.resolved]));
  const ticks = [0, Math.ceil(max / 2), max];
  const slot = plotW / trend.length;
  const barW = Math.min(14, slot / 3);
  const y = (v) => pad.top + plotH - (v / max) * plotH;

  const totals = trend.reduce((t, d) => ({ opened: t.opened + d.opened, resolved: t.resolved + d.resolved }), { opened: 0, resolved: 0 });

  return (
    <svg
      className="trend-chart"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`Last ${trend.length} days: ${totals.opened} incidents opened, ${totals.resolved} resolved`}
    >
      {ticks.map((t) => (
        <g key={t}>
          <line className="grid" x1={pad.left} x2={W - pad.right} y1={y(t)} y2={y(t)} />
          <text className="axis" x={pad.left - 8} y={y(t) + 4} textAnchor="end">{t}</text>
        </g>
      ))}
      {trend.map((d, i) => {
        const cx = pad.left + slot * i + slot / 2;
        return (
          <g className="day" key={d.date}>
            <title>{`${shortDate(d.date)}: ${d.opened} opened, ${d.resolved} resolved`}</title>
            {/* invisible full-height rect so hovering anywhere in the column shows the tooltip */}
            <rect x={cx - slot / 2} y={pad.top} width={slot} height={plotH} fill="transparent" />
            <rect className="bar-opened" x={cx - barW - 1} y={y(d.opened)} width={barW} height={y(0) - y(d.opened)} rx="3" />
            <rect className="bar-resolved" x={cx + 1} y={y(d.resolved)} width={barW} height={y(0) - y(d.resolved)} rx="3" />
            {i % 2 === trend.length % 2 && (
              <text className="axis" x={cx} y={H - 6} textAnchor="middle">{shortDate(d.date)}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Donut of active incidents per severity, total in the middle. */
export function SeverityDonut({ counts }) {
  const r = 52;
  const circumference = 2 * Math.PI * r;
  const total = SEVERITIES.reduce((sum, s) => sum + counts[s], 0);

  // Each segment starts where the previous one ended (offset is the running total).
  const segments = SEVERITIES.reduce(
    (acc, s) => {
      const length = total ? (counts[s] / total) * circumference : 0;
      acc.items.push({ s, length, offset: acc.offset });
      acc.offset += length;
      return acc;
    },
    { items: [], offset: 0 }
  ).items;

  return (
    <div className="donut-wrap">
      <svg className="donut" viewBox="0 0 140 140" role="img" aria-label={`${total} active incidents by severity`}>
        <circle className="track" cx="70" cy="70" r={r} />
        {segments.map(({ s, length, offset }) =>
          length > 0 ? (
            <circle
              key={s}
              cx="70"
              cy="70"
              r={r}
              stroke={SEV_COLORS[s]}
              strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 70 70)"
            />
          ) : null
        )}
        <text className="donut-total" x="70" y="72" textAnchor="middle">{total}</text>
        <text className="donut-caption" x="70" y="90" textAnchor="middle">active</text>
      </svg>
      <ul className="donut-legend">
        {SEVERITIES.map((s) => (
          <li key={s}>
            <i style={{ background: SEV_COLORS[s] }} />
            <span>
              {s} <span className="muted small">{SEVERITY_LABELS[s]}</span>
            </span>
            <b>{counts[s]}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
