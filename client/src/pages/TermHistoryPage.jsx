import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTerm } from '../api/terms.js';
import { usePlannedVsObserved, useTermPermits, useTermWaitlist } from '../api/history.js';
import { Icon } from '../components/Icon.jsx';
import { ErrorState, LoadingState, PageHeader } from '../components/PageState.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { STATE_TO_STATUS, day } from '../lib/format.js';

const PAGE = 50;

/** E10-S7: planned peak per shift against what the gates counted. */
function PlannedVsObserved({ termId }) {
  const { data, isLoading, isError, error } = usePlannedVsObserved(termId);
  if (isLoading) return <LoadingState message="Loading planned vs observed…" />;
  if (isError) return <ErrorState message={error.message} />;
  return (
    <section className="section" aria-labelledby="pvo-heading">
      <div className="section-head">
        <h2 id="pvo-heading">Planned vs observed peaks</h2>
        <span className="muted">
          {data.days
            ? `${data.days} counted days · ${data.note}`
            : 'No gate counts for this term yet.'}
        </span>
      </div>
      <div className="table-wrap">
        <table>
          <caption className="visually-hidden">
            Planned load against general capacity and observed gate peak against total bays, per
            lot, vehicle and shift. {data.note}
          </caption>
          <thead>
            <tr>
              <th scope="col">Lot</th>
              <th scope="col">Vehicle</th>
              <th scope="col">Shift</th>
              <th scope="col">Planned (general bays)</th>
              <th scope="col">Observed peak (all bays)</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={`${r.lotId}-${r.vehicle}-${r.window}`}>
                <th scope="row">{r.lotName}</th>
                <td>{r.vehicle}</td>
                <td>
                  {r.window} <span className="muted">{r.hours}</span>
                </td>
                <td>
                  {r.planned ? (
                    <>
                      {r.planned.load} / {r.planned.generalCap}{' '}
                      <StatusBadge status={STATE_TO_STATUS[r.plannedState] ?? 'ok'} />
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td>
                  {r.observed ? (
                    <>
                      {r.observed.peak} / {r.observed.totalBays}{' '}
                      <span className="muted">
                        (average daily peak {r.observed.averageDailyPeak})
                      </span>{' '}
                      <StatusBadge status={STATE_TO_STATUS[r.observedState] ?? 'ok'} />
                    </>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Permits({ termId }) {
  const { data, isLoading, isError, error } = useTermPermits(termId);
  const [shown, setShown] = useState(PAGE);
  if (isLoading) return <LoadingState message="Loading permits…" />;
  if (isError) return <ErrorState message={error.message} />;
  return (
    <section className="section" aria-labelledby="permits-heading">
      <div className="section-head">
        <h2 id="permits-heading">Permits ({data.items.length})</h2>
        <span className="muted">Issued at finalize or loaded from records</span>
      </div>
      <div className="table-wrap">
        <table>
          <caption className="visually-hidden">Permits issued this term</caption>
          <thead>
            <tr>
              <th scope="col">Permit</th>
              <th scope="col">Applicant</th>
              <th scope="col">Lot</th>
              <th scope="col">Vehicle</th>
              <th scope="col">Status</th>
              <th scope="col">Days used</th>
              <th scope="col">Typical hours</th>
              <th scope="col">Last seen</th>
            </tr>
          </thead>
          <tbody>
            {data.items.slice(0, shown).map((p) => (
              <tr key={p.permitId}>
                <td className="mono">{p.permitId}</td>
                <td>
                  <Link className="mono" to={`/applicants/${p.appId}`}>
                    {p.appId}
                  </Link>
                </td>
                <td>{p.lotId}</td>
                <td>{p.vehicle}</td>
                <td>{p.status}</td>
                <td>{p.usage ? `${p.usage.daysUsed} of ${p.usage.termWeekdays}` : '—'}</td>
                <td>
                  {p.usage?.typicalEntry ? `${p.usage.typicalEntry}–${p.usage.typicalExit}` : '—'}
                </td>
                <td>{p.usage?.lastSeen || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown < data.items.length && (
        <button
          type="button"
          className="btn btn-secondary"
          style={{ marginTop: 'var(--space-3)' }}
          onClick={() => setShown(data.items.length)}
        >
          Show all {data.items.length} permits
        </button>
      )}
    </section>
  );
}

function Waitlist({ termId }) {
  const { data, isLoading, isError, error } = useTermWaitlist(termId);
  if (isLoading) return <LoadingState message="Loading the waitlist…" />;
  if (isError) return <ErrorState message={error.message} />;
  return (
    <section className="section" aria-labelledby="waitlist-heading">
      <div className="section-head">
        <h2 id="waitlist-heading">Waitlist ({data.items.length})</h2>
        <span className="muted">By priority group, then date added</span>
      </div>
      <div className="table-wrap">
        <table>
          <caption className="visually-hidden">Waitlist at the end of the term</caption>
          <thead>
            <tr>
              <th scope="col">Position</th>
              <th scope="col">Applicant</th>
              <th scope="col">Requested lot</th>
              <th scope="col">Vehicle</th>
              <th scope="col">Added</th>
              <th scope="col">Reason</th>
              <th scope="col">At term end</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((w) => (
              <tr key={w.appId}>
                <td>{w.position}</td>
                <td>
                  <Link className="mono" to={`/applicants/${w.appId}`}>
                    {w.appId}
                  </Link>
                </td>
                <td>{w.requestedLot}</td>
                <td>{w.vehicle}</td>
                <td>{w.addedOn}</td>
                <td>{w.reason}</td>
                <td>{w.statusAtTermEnd.replace(/_/g, ' ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data.items.length && <p className="muted">Nobody was waitlisted.</p>}
      </div>
    </section>
  );
}

/** E10-S2: one term's history, read-only. */
export function TermHistoryPage() {
  const { termId } = useParams();
  const { data: term } = useTerm(termId);
  return (
    <main>
      <Link className="breadcrumb" to="/history">
        <Icon name="arrow-left" />
        All terms
      </Link>
      <PageHeader
        eyebrow="Term history"
        title={term?.name ?? 'Term'}
        sub={term ? `${day(term.startsOn)} → ${day(term.endsOn)} · ${term.status}` : undefined}
        actions={
          <>
            <Link className="btn btn-secondary" to={`/terms/${termId}`}>
              <Icon name="grid" />
              Allocation
            </Link>
            <Link className="btn btn-secondary" to={`/terms/${termId}/audit`}>
              <Icon name="history" />
              Audit log
            </Link>
          </>
        }
      />
      <PlannedVsObserved termId={termId} />
      <Permits termId={termId} />
      <Waitlist termId={termId} />
    </main>
  );
}
