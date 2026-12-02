const WINDOW_LABELS = {
  early: 'Early (05:00–13:00)',
  afternoon: 'Afternoon (13:00–21:00)',
  night: 'Night (21:00–05:00)',
};

function poolStatus(pool) {
  if (pool.over) return { word: 'Over capacity', icon: '✕' };
  if (pool.risk) return { word: 'Near capacity', icon: '⚠' };
  return { word: 'Within capacity', icon: '✓' };
}

/** E4-S2-T1: early/afternoon/night load vs general capacity, per vehicle pool. */
export function OccupancyBars({ label, pool }) {
  if (!pool) return null;
  const { word, icon } = poolStatus(pool);

  return (
    <div className="occupancy-pool">
      <h4>
        {label}{' '}
        <span>
          {icon} {word}
        </span>
      </h4>
      <ul className="occupancy-bars">
        {Object.entries(pool.load).map(([window, load]) => {
          const pct = pool.generalCap > 0 ? load / pool.generalCap : load > 0 ? Infinity : 0;
          const pctLabel = Number.isFinite(pct) ? `${Math.round(pct * 100)}%` : '∞%';
          const windowLabel = WINDOW_LABELS[window] ?? window;
          return (
            <li key={window}>
              <span className="window-label">{windowLabel}</span>
              <span
                role="img"
                className="bar"
                aria-label={`${windowLabel}: ${load} of ${pool.generalCap} bays, ${pctLabel}`}
              >
                <span className="bar-track">
                  <span className="bar-fill" style={{ width: `${Math.min(100, pct * 100)}%` }} />
                </span>
                <span className="bar-text">
                  {load} / {pool.generalCap} &middot; {pctLabel}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
