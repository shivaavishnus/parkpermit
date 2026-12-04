import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useCancelPermit, useCarryOver } from '../api/history.js';
import { ErrorState, LoadingState, PageHeader } from '../components/PageState.jsx';

function CancelPermit({ termId, permit }) {
  const cancel = useCancelPermit(termId);
  const [note, setNote] = useState('');
  return (
    <form
      className="page-actions"
      onSubmit={(e) => {
        e.preventDefault();
        cancel.mutate({ termId: permit.termId, permitId: permit.permitId, note });
      }}
    >
      <label className="visually-hidden" htmlFor={`note-${permit.permitId}`}>
        Note for cancelling {permit.permitId}
      </label>
      <input
        id={`note-${permit.permitId}`}
        className="input"
        placeholder="Note (required)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        required
      />
      <button type="submit" className="btn btn-danger btn-sm" disabled={cancel.isPending}>
        Cancel permit
      </button>
      {cancel.isError && (
        <span role="alert" className="alert alert-error">
          {cancel.error.message}
        </span>
      )}
    </form>
  );
}

/**
 * E10-S5: what carries over from the previous term. Advisory: these lists never change
 * placement or ranking; the admin decides what to do with each.
 */
export function CarryOverPage() {
  const { termId } = useParams();
  const { data, isLoading, isError, error } = useCarryOver(termId);
  return (
    <main>
      <PageHeader
        eyebrow="Term setup"
        title="Carry-over"
        sub={
          data?.previousTerm
            ? `Compared with ${data.previousTerm.name}. For your decisions only; the allocation does not use it.`
            : 'For your decisions only; the allocation does not use it.'
        }
      />
      {isLoading && <LoadingState message="Comparing with the previous term…" />}
      {isError && <ErrorState message={error.message} />}
      {data && !data.previousTerm && <p className="muted">There is no previous term to compare.</p>}
      {data && (
        <div className="stack">
          <section className="card" aria-labelledby="stale-heading">
            <h2 id="stale-heading" className="card-title">
              Permits held by people no longer on campus ({data.stalePermits.length})
            </h2>
            {data.stalePermits.length === 0 ? (
              <p className="muted">None.</p>
            ) : (
              <ul className="msg-list">
                {data.stalePermits.map((p) => (
                  <li key={p.permitId} className="stack">
                    <span>
                      <span className="mono">{p.permitId}</span> ·{' '}
                      <Link to={`/applicants/${p.appId}`}>{p.appId}</Link> · {p.lotId} — {p.reason}
                    </span>
                    <CancelPermit termId={termId} permit={p} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card" aria-labelledby="acc-heading">
            <h2 id="acc-heading" className="card-title">
              Accessibility permit without a valid record ({data.accessibilityWithoutRecord.length})
            </h2>
            <p className="field-hint">
              Check with the Campus Accessibility Office before the term starts. Only the
              record&rsquo;s validity is checked; no other details are held.
            </p>
            {data.accessibilityWithoutRecord.length === 0 ? (
              <p className="muted">Every holder has a valid record.</p>
            ) : (
              <p className="mono">{data.accessibilityWithoutRecord.join(', ')}</p>
            )}
          </section>

          <section className="card" aria-labelledby="wait-heading">
            <h2 id="wait-heading" className="card-title">
              Previous waitlist ({data.previousWaitlist.length})
            </h2>
            {data.previousWaitlist.length === 0 ? (
              <p className="muted">Empty.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <caption className="visually-hidden">Previous term&rsquo;s waitlist</caption>
                  <thead>
                    <tr>
                      <th scope="col">Position</th>
                      <th scope="col">Applicant</th>
                      <th scope="col">Requested lot</th>
                      <th scope="col">At term end</th>
                      <th scope="col">Applied again</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.previousWaitlist.map((w) => (
                      <tr key={w.appId}>
                        <td>{w.position}</td>
                        <td>
                          <Link className="mono" to={`/applicants/${w.appId}`}>
                            {w.appId}
                          </Link>
                        </td>
                        <td>{w.requestedLot}</td>
                        <td>{w.statusAtTermEnd.replace(/_/g, ' ')}</td>
                        <td>{w.reapplied ? 'Yes' : 'No'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card" aria-labelledby="ret-heading">
            <h2 id="ret-heading" className="card-title">
              Returning applicants ({data.returning.length})
            </h2>
            <p className="muted">Applied in the previous term too.</p>
          </section>
        </div>
      )}
    </main>
  );
}
