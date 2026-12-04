import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { isNoAllocationError } from '../api/allocation.js';
import { useDecisions } from '../api/decisions.js';
import { DecisionActions } from '../components/DecisionActions.jsx';
import { FLAG_INFO, FlagChip } from '../components/FlagChip.jsx';
import { Icon } from '../components/Icon.jsx';
import {
  ErrorState,
  LoadingState,
  NoAllocationState,
  PageHeader,
} from '../components/PageState.jsx';
import { ReasonCell } from '../components/ReasonCell.jsx';
import { Badge } from '../components/StatusBadge.jsx';
import { SHIFT_LABELS, STATUS_LABELS, TYPE_LABELS } from '../lib/labels.js';

/** Card accent by severity: unplaced is most urgent, exclusions are confirmations. */
const TONE = { unplaced: 'over', suggested: 'risk', excluded: 'neutral' };

function DecisionCard({ termId, item, lotNames }) {
  const choices = (item.prefs ?? []).map((id) => lotNames[id] ?? id);
  return (
    <li className={`decision-card tone-${TONE[item.status] ?? 'neutral'}`}>
      <div>
        <h2>
          <Link className="mono" to={`/applicants/${item.appId}`}>
            {item.appId}
          </Link>{' '}
          &middot; {STATUS_LABELS[item.status] ?? item.status}
          {item.lotName ? ` · ${item.lotName}` : ''}
        </h2>
        <p className="decision-facts">
          <span>{TYPE_LABELS[item.type] ?? item.type}</span>
          <span>{SHIFT_LABELS[item.shift] ?? item.shift} shift</span>
          {item.vehicle && (
            <span>
              <Icon name={item.vehicle === 'bike' ? 'bike' : 'car'} /> {item.vehicle}
            </span>
          )}
          {item.homeBlock && <span>Home block {item.homeBlock}</span>}
          {choices.length > 0 && <span>Chose: {choices.join(' → ')}</span>}
        </p>
        <div>
          {item.accessibility && (
            <Badge tone="brand" icon="accessible" className="flag-chip">
              Accessibility permit holder
            </Badge>
          )}
          {item.flags.map((f) => (
            <FlagChip key={f} flag={f} />
          ))}
        </div>
        <div className="decision-reason">
          <ReasonCell reason={item.reason} label={item.appId} />
        </div>
      </div>
      <DecisionActions termId={termId} item={item} />
    </li>
  );
}

/** E5-S1, E5-S2: the open decision queue, filterable by lot and flag, with inline resolve actions. */
export function DecisionsPage() {
  const { termId } = useParams();
  const [lot, setLot] = useState('');
  const [flag, setFlag] = useState('');
  const { data, isLoading, isError, error } = useDecisions(termId, {
    lot: lot || undefined,
    flag: flag || undefined,
  });

  if (isLoading) {
    return (
      <main>
        <LoadingState message="Loading decisions…" />
      </main>
    );
  }

  if (isError) {
    return (
      <main>
        <PageHeader eyebrow="Needs your decision" title="Decisions" />
        {isNoAllocationError(error) ? (
          <NoAllocationState termId={termId} />
        ) : (
          <ErrorState message={error.message} />
        )}
      </main>
    );
  }

  const { count, items, lots, flags } = data;
  const lotNames = Object.fromEntries(lots.map((l) => [l.lotId, l.name]));

  return (
    <main>
      <PageHeader
        eyebrow="Needs your decision"
        title="Decisions"
        sub={
          <span aria-live="polite">
            {count} applicant{count === 1 ? '' : 's'} need{count === 1 ? 's' : ''} a decision.
          </span>
        }
      />

      <div className="decision-filters">
        <div className="field">
          <label htmlFor="decision-lot-filter">Lot</label>
          <select
            id="decision-lot-filter"
            className="select"
            value={lot}
            onChange={(event) => setLot(event.target.value)}
          >
            <option value="">All lots</option>
            {lots.map((l) => (
              <option key={l.lotId} value={l.lotId}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="decision-flag-filter">Flag</label>
          <select
            id="decision-flag-filter"
            className="select"
            value={flag}
            onChange={(event) => setFlag(event.target.value)}
          >
            <option value="">All flags</option>
            {flags.map((f) => (
              <option key={f} value={f}>
                {FLAG_INFO[f]?.label ?? f}
              </option>
            ))}
          </select>
        </div>
        <p className="field-hint" style={{ marginLeft: 'auto', maxWidth: '28rem' }}>
          Ordered by urgency: accessibility unmet, no longer on campus, unplaced, suggested. Every
          resolution needs a note and is audited.
        </p>
      </div>

      {items.length === 0 ? (
        <div className="card state state-center">
          <Icon name="check-circle" className="icon" />
          <p>No decisions match your filters.</p>
        </div>
      ) : (
        <ul className="decision-list">
          {items.map((item) => (
            <DecisionCard key={item.appId} termId={termId} item={item} lotNames={lotNames} />
          ))}
        </ul>
      )}
    </main>
  );
}
