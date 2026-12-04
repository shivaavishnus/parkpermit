import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLotApproval } from '../api/approvals.js';
import { useLotDetail } from '../api/allocation.js';
import { AccessibilityPanel } from '../components/AccessibilityPanel.jsx';
import { ApplicantTable } from '../components/ApplicantTable.jsx';
import { Icon } from '../components/Icon.jsx';
import { OccupancyBars } from '../components/OccupancyBars.jsx';
import { ErrorState, LoadingState } from '../components/PageState.jsx';
import { Badge, StatusBadge } from '../components/StatusBadge.jsx';
import { lotStatus } from '../lib/status.js';

/** Approval readiness plus the approve / unapprove action (E7-S1). */
function ApprovalPanel({
  termId,
  lotId,
  placements,
  occupancy,
  accessibility,
  approval,
  version,
  readOnly,
}) {
  const [overrideReason, setOverrideReason] = useState('');
  const approvalMutation = useLotApproval(termId);
  const openDecisions = placements.filter(
    (p) =>
      ['NEEDS_DECISION', 'NO_LONGER_ON_CAMPUS'].some((f) => (p.flags ?? []).includes(f)) &&
      !p.resolved,
  ).length;
  const over = Boolean(occupancy && (occupancy.car.over || occupancy.bike.over));
  const overOk = !over || Boolean(approval?.overrideReason) || overrideReason.trim().length > 0;
  const items = [
    {
      ok: openDecisions === 0,
      label: openDecisions === 0 ? 'Decisions resolved' : `${openDecisions} decision(s) open`,
    },
    {
      ok: overOk,
      label: !over
        ? 'Peak ≤ 100% of general capacity'
        : overOk
          ? 'Over 100% with an override reason'
          : 'Over capacity: an override reason is needed',
    },
    {
      ok: Boolean(accessibility?.ok),
      label: accessibility?.ok ? 'Accessibility confirmed' : 'Accessibility pending',
    },
  ];
  const canApprove = !readOnly && openDecisions === 0 && overOk;

  function submit(event) {
    event.preventDefault();
    approvalMutation.mutate({
      lotId,
      approve: !approval?.approved,
      overrideReason: over ? overrideReason.trim() : undefined,
      expectedVersion: version ?? undefined,
    });
  }

  return (
    <section className="card" aria-labelledby="checklist-heading">
      <h2 id="checklist-heading" className="card-title">
        Approval
      </h2>
      <ul className="msg-list">
        {items.map((item) => (
          <li key={item.label} className={`alert alert-${item.ok ? 'ok' : 'warn'}`}>
            <Icon name={item.ok ? 'check-circle' : 'alert-triangle'} />
            <span>{item.label}</span>
          </li>
        ))}
      </ul>
      {approval?.approved && (
        <p className="field-hint" style={{ marginTop: 'var(--space-3)' }}>
          Approved {approval.approvedAt ? new Date(approval.approvedAt).toLocaleString() : ''}
          {approval.overrideReason ? ` · Override: ${approval.overrideReason}` : ''}
        </p>
      )}
      {readOnly ? (
        <p className="field-hint" style={{ marginTop: 'var(--space-3)' }}>
          <Icon name="lock" /> This term is finalized and read-only.
        </p>
      ) : (
        <form className="stack" style={{ marginTop: 'var(--space-3)' }} onSubmit={submit}>
          {over && !approval?.approved && (
            <div className="field">
              <label htmlFor="override-reason">Override reason (peak over 100%)</label>
              <textarea
                id="override-reason"
                className="textarea"
                rows={2}
                value={overrideReason}
                onChange={(event) => setOverrideReason(event.target.value)}
              />
              <span className="field-hint">Recorded with the approval in the audit log.</span>
            </div>
          )}
          {approvalMutation.isError && (
            <p role="alert" className="alert alert-error">
              <Icon name="x-circle" />
              <span>{approvalMutation.error.message}</span>
            </p>
          )}
          <div>
            <button
              type="submit"
              className={`btn ${approval?.approved ? 'btn-secondary' : 'btn-primary'}`}
              disabled={approvalMutation.isPending || (!approval?.approved && !canApprove)}
            >
              <Icon name={approval?.approved ? 'undo' : 'check'} />
              {approvalMutation.isPending
                ? 'Saving…'
                : approval?.approved
                  ? 'Unapprove lot'
                  : 'Approve lot'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

/** The previous term's gate counts by hour: context only, never used in capacity math. */
function PastOccupancy({ history }) {
  if (!history) return null;
  const hours = history.car.map((c) => ({
    hour: c.hour,
    car: c,
    bike: history.bike.find((b) => b.hour === c.hour),
  }));
  return (
    <section className="section" aria-labelledby="past-heading">
      <div className="section-head">
        <h2 id="past-heading">Past occupancy by hour</h2>
        <span className="muted">
          {history.termName}, {history.days} sampled weekdays · {history.note}
        </span>
      </div>
      <div className="table-wrap">
        <table>
          <caption className="visually-hidden">
            Observed vehicles per hour in {history.termName}. {history.note}
          </caption>
          <thead>
            <tr>
              <th scope="col">Hour</th>
              <th scope="col">Cars (average)</th>
              <th scope="col">Cars (highest)</th>
              <th scope="col">Bikes (average)</th>
              <th scope="col">Bikes (highest)</th>
            </tr>
          </thead>
          <tbody>
            {hours.map((h) => (
              <tr key={h.hour}>
                <th scope="row">{String(h.hour).padStart(2, '0')}:00</th>
                <td>{h.car.avg}</td>
                <td>{h.car.max}</td>
                <td>{h.bike?.avg ?? '—'}</td>
                <td>{h.bike?.max ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** E4-S2, E4-S3, E4-S4: occupancy by shift, accessibility confirmation, applicant table. */
export function LotDetailPage() {
  const { termId, lotId } = useParams();
  const { data, isLoading, isError, error } = useLotDetail(termId, lotId);

  if (isLoading) {
    return (
      <main>
        <LoadingState message="Loading lot detail…" />
      </main>
    );
  }

  if (isError) {
    return (
      <main>
        <ErrorState message={error.message} />
      </main>
    );
  }

  const {
    lot,
    occupancy,
    approval,
    accessibility,
    placements,
    version,
    termStatus,
    pastOccupancy,
  } = data;
  const readOnly = termStatus === 'finalized';
  const status = occupancy ? lotStatus(occupancy) : 'ok';

  return (
    <main>
      <Link className="breadcrumb" to={`/terms/${termId}`}>
        <Icon name="arrow-left" />
        Back to dashboard
      </Link>
      <div className="page-head">
        <span className="block-badge" aria-hidden="true">
          {lot.block}
        </span>
        <div className="page-head-text">
          <span className="eyebrow">Block {lot.block}</span>
          <h1>{lot.name}</h1>
        </div>
        <div className="page-actions">
          {occupancy && <StatusBadge status={status} />}
          {approval?.approved ? (
            <Badge tone="ok" icon="check">
              Approved
            </Badge>
          ) : (
            <Badge tone="neutral">Not approved</Badge>
          )}
        </div>
      </div>

      {occupancy ? (
        <div className="hero">
          <section className="card" aria-labelledby="occupancy-heading">
            <h2 id="occupancy-heading" className="card-title">
              Occupancy by shift
            </h2>
            <OccupancyBars label="Car" pool={occupancy.car} />
            <OccupancyBars label="Bike" pool={occupancy.bike} />
            {lot.pastPeakCount != null && (
              <p className="field-hint" style={{ marginTop: 'var(--space-4)' }}>
                Past peak count {lot.pastPeakCount} · includes visitors and contractors · context
                only
              </p>
            )}
          </section>
          <div className="stack">
            <ApprovalPanel
              termId={termId}
              lotId={lotId}
              placements={placements}
              occupancy={occupancy}
              accessibility={accessibility}
              approval={approval}
              version={version}
              readOnly={readOnly}
            />
            <AccessibilityPanel occupancy={occupancy} accessibility={accessibility} />
          </div>
        </div>
      ) : (
        <div className="card state">
          <p>No allocation has been run for this term yet.</p>
        </div>
      )}

      <div className="section-head section">
        <h2>Applicants</h2>
        <span className="muted">Every outcome has a shareable one-sentence reason</span>
      </div>
      <ApplicantTable termId={termId} placements={placements} readOnly={readOnly} />
      <PastOccupancy history={pastOccupancy} />
    </main>
  );
}
