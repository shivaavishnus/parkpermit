import { Link, useParams } from 'react-router-dom';
import { useApplicantHistory } from '../api/history.js';
import { Icon } from '../components/Icon.jsx';
import { ErrorState, LoadingState, PageHeader } from '../components/PageState.jsx';

/**
 * E10-S3: one applicant across terms, for the admin's decisions. Shows no name and no
 * accessibility data, and nothing here is used by the allocation.
 */
export function ApplicantHistoryPage() {
  const { appId } = useParams();
  const { data, isLoading, isError, error } = useApplicantHistory(appId);
  return (
    <main>
      <Link className="breadcrumb" to="/history">
        <Icon name="arrow-left" />
        History
      </Link>
      <PageHeader
        eyebrow="Applicant history"
        title={appId.toUpperCase()}
        sub="Context for your decisions only; the allocation never uses past terms."
      />
      {isLoading && <LoadingState message="Loading applicant history…" />}
      {isError && <ErrorState message={error.message} />}
      {data && (
        <ol className="stack" style={{ listStyle: 'none', padding: 0 }}>
          {data.items.map((t) => (
            <li key={t.termId} className="card">
              <h2 className="card-title">
                <Link to={`/history/${t.termId}`}>{t.termName}</Link>{' '}
                <span className="muted">({t.termStatus})</span>
              </h2>
              <dl className="detail-list">
                <dt>Applied as</dt>
                <dd>
                  {t.application.type}, {t.application.vehicle}, {t.application.shift} shift
                  {t.application.arrivalTime
                    ? ` (${t.application.arrivalTime}–${t.application.departureTime})`
                    : ''}
                  , home block {t.application.homeBlock}
                </dd>
                <dt>Choices</dt>
                <dd>{t.application.prefs.join(', ') || '—'}</dd>
                <dt>On campus</dt>
                <dd>{t.application.activeOnCampus ? 'Yes' : 'No'}</dd>
                <dt>Outcome</dt>
                <dd>
                  {t.outcome ? (
                    <>
                      {t.outcome.status}
                      {t.outcome.lotId ? ` · ${t.outcome.lotId}` : ''}
                      {t.outcome.choiceRank ? ` · choice ${t.outcome.choiceRank}` : ''}
                      <br />
                      <span className="muted">{t.outcome.reason}</span>
                    </>
                  ) : (
                    'Not allocated yet'
                  )}
                </dd>
                <dt>Permit</dt>
                <dd>
                  {t.permit
                    ? `${t.permit.permitId} · ${t.permit.lotId} · ${t.permit.status}${
                        t.permit.daysUsed != null
                          ? ` · used ${t.permit.daysUsed} of ${t.permit.termWeekdays} days, last seen ${t.permit.lastSeen}`
                          : ''
                      }`
                    : 'None'}
                </dd>
                <dt>Waitlist</dt>
                <dd>
                  {t.waitlist
                    ? `Position ${t.waitlist.position} for ${t.waitlist.requestedLot} (${t.waitlist.status.replace(/_/g, ' ')})`
                    : '—'}
                </dd>
              </dl>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
