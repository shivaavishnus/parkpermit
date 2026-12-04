import { Link, useParams } from 'react-router-dom';
import { useAudit } from '../api/approvals.js';
import { Icon } from '../components/Icon.jsx';
import { ErrorState, LoadingState, PageHeader } from '../components/PageState.jsx';

const ACTION_TEXT = {
  upload: 'Data uploaded',
  'upload:replace': 'Data replaced',
  run: 'Allocation run',
  move: 'Applicant moved',
  undo: 'Move undone',
  approve: 'Lot approved',
  'approve:override': 'Lot approved with override',
  unapprove: 'Lot unapproved',
  finalize: 'Term finalized',
  'decision:accept_suggestion': 'Suggestion accepted',
  'decision:waitlist': 'Waitlisted',
  'decision:confirm_exclusion': 'Exclusion confirmed',
  'decision:reinstate': 'Reinstated',
};

/** Short, factual before → after text; placements show lot and status only. */
function change(event) {
  const show = (v) => {
    if (!v) return '—';
    if (v.status && 'lotId' in v) return `${v.lotId ?? 'no lot'} · ${v.status}`;
    if ('approved' in v) return v.approved ? 'approved' : 'not approved';
    if (v.summary?.applicants != null) return `${v.summary.applicants} applicants`;
    if (v.summary?.placed != null) return `${v.summary.placed} placed`;
    return v.status ?? '—';
  };
  return `${show(event.before)} → ${show(event.after)}`;
}

/** E7-S3: every saved change to the term, newest first. */
export function AuditPage() {
  const { termId } = useParams();
  const { data, isLoading, isError, error } = useAudit(termId);

  return (
    <main>
      <Link className="breadcrumb" to={`/terms/${termId}`}>
        <Icon name="arrow-left" />
        Back to dashboard
      </Link>
      <PageHeader
        eyebrow="Term history"
        title="Audit log"
        sub="Every upload, run, move, decision, approval and finalization, as stored."
      />
      {isLoading && <LoadingState message="Loading the audit log…" />}
      {isError && <ErrorState message={error.message} />}
      {data && (
        <div className="table-wrap">
          <table>
            <caption className="visually-hidden">Audit events, newest first</caption>
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Action</th>
                <th scope="col">Applicant / lot</th>
                <th scope="col">Change</th>
                <th scope="col">Note</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((e) => (
                <tr key={e.id}>
                  <td>{new Date(e.at).toLocaleString()}</td>
                  <td>
                    {ACTION_TEXT[e.action] ?? e.action}
                    {e.undone ? ' (undone)' : ''}
                  </td>
                  <td>{e.appId ?? e.lotId ?? '—'}</td>
                  <td>{change(e)}</td>
                  <td>
                    {e.note}
                    {e.overrideReason ? ` · Override: ${e.overrideReason}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data.items.length && <p className="muted">No changes recorded yet.</p>}
        </div>
      )}
    </main>
  );
}
