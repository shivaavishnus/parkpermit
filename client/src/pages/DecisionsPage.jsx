import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { isNoAllocationError } from '../api/allocation.js';
import { useDecisions } from '../api/decisions.js';
import { DecisionActions } from '../components/DecisionActions.jsx';
import { FlagChip } from '../components/FlagChip.jsx';
import { ReasonCell } from '../components/ReasonCell.jsx';

const STATUS_LABELS = { excluded: 'Excluded', unplaced: 'Unplaced', suggested: 'Suggested' };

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
        <p role="status">Loading decisions…</p>
      </main>
    );
  }

  if (isError) {
    if (isNoAllocationError(error)) {
      return (
        <main>
          <h1>Decisions</h1>
          <p>No allocation has been run for this term yet.</p>
          <Link to={`/terms/${termId}/upload`}>Go to upload</Link>
        </main>
      );
    }
    return (
      <main>
        <h1>Decisions</h1>
        <p role="alert">{error.message}</p>
      </main>
    );
  }

  const { count, items, lots, flags } = data;

  return (
    <main>
      <p>
        <Link to={`/terms/${termId}`}>&larr; Back to dashboard</Link>
      </p>
      <h1>Decisions</h1>
      <p>
        {count} applicant{count === 1 ? '' : 's'} need{count === 1 ? 's' : ''} a decision.
      </p>

      <div className="table-controls">
        <div>
          <label htmlFor="decision-lot-filter">Lot</label>
          <select
            id="decision-lot-filter"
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
        <div>
          <label htmlFor="decision-flag-filter">Flag</label>
          <select
            id="decision-flag-filter"
            value={flag}
            onChange={(event) => setFlag(event.target.value)}
          >
            <option value="">All flags</option>
            {flags.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>
      </div>

      <ul className="decision-list">
        {items.map((item) => (
          <li key={item.appId}>
            <h2>
              {item.appId} &middot; {STATUS_LABELS[item.status] ?? item.status}
              {item.lotName ? ` · ${item.lotName}` : ''}
            </h2>
            <p>
              {item.type}, {item.shift} shift
              {item.accessibility ? ', accessibility permit holder' : ''}.
            </p>
            {item.flags.map((f) => (
              <FlagChip key={f} flag={f} />
            ))}
            <ReasonCell reason={item.reason} label={item.appId} />
            <DecisionActions termId={termId} item={item} lots={lots} />
          </li>
        ))}
        {items.length === 0 && <p>No decisions match your filters.</p>}
      </ul>
    </main>
  );
}
