import { WINDOWS } from '../lib/labels.js';
import {
  STATUS,
  pctLabel,
  poolStatus,
  ratio,
  windowStatus,
  RISK_THRESHOLD,
} from '../lib/status.js';
import { Icon } from './Icon.jsx';
import { StatusBadge } from './StatusBadge.jsx';

const POOL_ICON = { Car: 'car', Bike: 'bike' };

/**
 * One shift-window meter: track scaled to max(capacity, load) so over-capacity runs past the
 * 100% marker instead of being clipped; a guide marks the 90% risk line.
 */
export function ShiftMeter({ load, cap, label }) {
  const status = windowStatus(load, cap);
  const r = ratio(load, cap);
  const scale = Math.max(cap, load, 1);
  return (
    <span
      role="img"
      className={`meter tone-${status}`}
      aria-label={`${label}: ${load} of ${cap} bays, ${pctLabel(r)}, ${STATUS[status].label.toLowerCase()}`}
    >
      <span className="meter-fill" style={{ '--fill': load / scale }} />
      {cap > 0 && (
        <>
          <span
            className="meter-guide"
            style={{ left: `${((cap * RISK_THRESHOLD) / scale) * 100}%` }}
          />
          <span className="meter-mark" style={{ left: `calc(${(cap / scale) * 100}% - 1px)` }} />
        </>
      )}
    </span>
  );
}

/**
 * E4-S2-T1 "shift strip": early / afternoon / night load against general capacity for one
 * vehicle pool, each as a meter plus `load / cap · %` and a status word.
 */
export function OccupancyBars({ label, pool, compact = false, headingLevel = 3 }) {
  if (!pool?.load) return null;
  const Heading = `h${headingLevel}`;
  const status = poolStatus(pool);

  return (
    <div className={`pool${compact ? ' pool-compact' : ''}`}>
      <div className="pool-head">
        <Heading className="pool-title">
          {POOL_ICON[label] && <Icon name={POOL_ICON[label]} />}
          {label}
        </Heading>
        {!compact && <StatusBadge status={status} />}
      </div>
      <ul className="shift-strip">
        {WINDOWS.map((w) => {
          const load = pool.load[w.key] ?? 0;
          const st = windowStatus(load, pool.generalCap);
          return (
            <li key={w.key} className={`shift tone-${st}`}>
              <div className="shift-top">
                <span className="shift-name">{w.name}</span>
                <span className="shift-hours">{w.hours}</span>
              </div>
              <ShiftMeter load={load} cap={pool.generalCap} label={w.long} />
              <div className="shift-figures">
                <span>
                  <strong>{load}</strong> / {pool.generalCap}
                </span>
                <span className="pct">{pctLabel(ratio(load, pool.generalCap))}</span>
              </div>
            </li>
          );
        })}
      </ul>
      {!compact && pool.shared && pool.permits != null && (
        <p className="pool-note">
          {pool.permits} permits share {pool.generalCap} general bays across shifts.
        </p>
      )}
    </div>
  );
}
