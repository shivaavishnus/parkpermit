import { Link, useParams } from 'react-router-dom';
import { useLotDetail } from '../api/allocation.js';
import { AccessibilityPanel } from '../components/AccessibilityPanel.jsx';
import { ApplicantTable } from '../components/ApplicantTable.jsx';
import { Icon } from '../components/Icon.jsx';
import { OccupancyBars } from '../components/OccupancyBars.jsx';
import { ErrorState, LoadingState } from '../components/PageState.jsx';
import { Badge, StatusBadge } from '../components/StatusBadge.jsx';
import { lotStatus } from '../lib/status.js';

/** Approval readiness at a glance (team decision 4: "approve a lot quickly"). */
function ApprovalChecklist({ placements, occupancy, accessibility, approval }) {
  const openDecisions = placements.filter(
    (p) => (p.flags ?? []).includes('NEEDS_DECISION') && !p.resolved,
  ).length;
  const overOk =
    !occupancy ||
    (!occupancy.car.over && !occupancy.bike.over) ||
    Boolean(approval?.overrideReason);
  const items = [
    {
      ok: openDecisions === 0,
      label: openDecisions === 0 ? 'Decisions resolved' : `${openDecisions} decision(s) open`,
    },
    {
      ok: overOk,
      label: overOk ? 'Peak ≤ 100% of general capacity' : 'Over capacity without override',
    },
    {
      ok: Boolean(accessibility?.ok),
      label: accessibility?.ok ? 'Accessibility confirmed' : 'Accessibility pending',
    },
  ];
  return (
    <section className="card" aria-labelledby="checklist-heading">
      <h2 id="checklist-heading" className="card-title">
        Approval checklist
      </h2>
      <ul className="msg-list">
        {items.map((item) => (
          <li key={item.label} className={`alert alert-${item.ok ? 'ok' : 'warn'}`}>
            <Icon name={item.ok ? 'check-circle' : 'alert-triangle'} />
            <span>{item.label}</span>
          </li>
        ))}
      </ul>
      <p className="field-hint" style={{ marginTop: 'var(--space-3)' }}>
        Approving lots arrives with E7; this checklist shows readiness now.
      </p>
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

  const { lot, occupancy, approval, accessibility, placements } = data;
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
            <ApprovalChecklist
              placements={placements}
              occupancy={occupancy}
              accessibility={accessibility}
              approval={approval}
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
      <ApplicantTable termId={termId} placements={placements} />
    </main>
  );
}
