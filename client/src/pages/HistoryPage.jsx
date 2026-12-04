import { Link } from 'react-router-dom';
import { useHistoryTerms } from '../api/history.js';
import { Icon } from '../components/Icon.jsx';
import { ErrorState, LoadingState, PageHeader } from '../components/PageState.jsx';
import { day, pct } from '../lib/format.js';

/** E10-S2: every term's results, from the database; nothing to upload. */
export function HistoryPage() {
  const { data, isLoading, isError, error } = useHistoryTerms();
  return (
    <main>
      <PageHeader
        eyebrow="History"
        title="Past terms"
        sub="Built from each finalized term and from imported gate counts. Read-only."
      />
      {isLoading && <LoadingState message="Loading history…" />}
      {isError && <ErrorState message={error.message} />}
      {data && (
        <div className="table-wrap">
          <table>
            <caption className="visually-hidden">Terms, newest first</caption>
            <thead>
              <tr>
                <th scope="col">Term</th>
                <th scope="col">Dates</th>
                <th scope="col">Status</th>
                <th scope="col">Applicants</th>
                <th scope="col">Placed</th>
                <th scope="col">In a chosen lot</th>
                <th scope="col">Highest peak</th>
                <th scope="col">Accessibility</th>
                <th scope="col">Active permits</th>
                <th scope="col">Waitlist</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((t) => (
                <tr key={t.id}>
                  <th scope="row">
                    <Link to={`/history/${t.id}`}>{t.name}</Link>
                  </th>
                  <td>
                    {day(t.startsOn)} → {day(t.endsOn)}
                  </td>
                  <td>
                    {t.status === 'finalized' && <Icon name="lock" />} {t.status}
                  </td>
                  <td>{t.applicants ?? '—'}</td>
                  <td>{t.placed ?? '—'}</td>
                  <td>{pct(t.inChoicePct)}</td>
                  <td>{pct(t.maxPeakPct)}</td>
                  <td>
                    {t.accessibilityOk == null
                      ? '—'
                      : t.accessibilityOk
                        ? 'All honoured'
                        : 'Pending'}
                  </td>
                  <td>{t.activePermits}</td>
                  <td>{t.waitlist}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data.items.length && <p className="muted">No terms yet.</p>}
        </div>
      )}
    </main>
  );
}
