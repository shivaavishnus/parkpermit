import { Link, useParams } from 'react-router-dom';
import { isNoAllocationError, useAllocation } from '../api/allocation.js';
import { useState } from 'react';
import { exportHref, useFinalizeTerm } from '../api/approvals.js';
import { useUndoMove } from '../api/moves.js';
import { Icon } from '../components/Icon.jsx';
import { KpiStrip } from '../components/KpiStrip.jsx';
import { LotCard } from '../components/LotCard.jsx';
import {
  ErrorState,
  LoadingState,
  NoAllocationState,
  PageHeader,
} from '../components/PageState.jsx';
import { lotStatus, statusRank } from '../lib/status.js';

/** Lots needing attention first (over, then near capacity), then by id. */
function byAttention(a, b) {
  return statusRank(lotStatus(b)) - statusRank(lotStatus(a)) || a.lotId.localeCompare(b.lotId);
}

function AttentionBanner({ lots, summary, termId }) {
  const over = lots.filter((l) => lotStatus(l) === 'over').length;
  const risk = lots.filter((l) => lotStatus(l) === 'risk').length;
  const open = summary.openDecisions ?? 0;
  if (!over && !risk && !open) {
    return (
      <div className="banner tone-ok" role="status">
        <Icon name="check-circle" />
        All lots within capacity and no open decisions — ready for approval.
      </div>
    );
  }
  const parts = [];
  if (over) parts.push(`${over} lot${over === 1 ? '' : 's'} over capacity`);
  if (risk) parts.push(`${risk} lot${risk === 1 ? '' : 's'} near capacity`);
  if (open) parts.push(`${open} decision${open === 1 ? '' : 's'} open`);
  return (
    <div className={`banner tone-${over ? 'over' : 'risk'}`}>
      <Icon name={over ? 'x-circle' : 'alert-triangle'} />
      <span>{parts.join(' · ')}</span>
      {open > 0 && (
        <Link className="btn btn-secondary btn-sm" to={`/terms/${termId}/decisions`}>
          Review decisions
        </Link>
      )}
    </div>
  );
}

/**
 * E7-S2: finalize only after every lot is approved and every decision resolved, and only on
 * an explicit confirmation. Once finalized the term is read-only and the CSV export opens.
 */
function FinalizePanel({ termId, data, lots, approved }) {
  const [confirming, setConfirming] = useState(false);
  const finalize = useFinalizeTerm(termId);
  if (data.termStatus === 'finalized') {
    return (
      <div className="banner tone-ok" role="status">
        <Icon name="lock" />
        <span>
          Finalized {data.finalizedAt ? new Date(data.finalizedAt).toLocaleString() : ''} ·
          read-only
        </span>
        <a className="btn btn-primary btn-sm" href={exportHref(termId)} download>
          <Icon name="download" />
          Export CSV
        </a>
      </div>
    );
  }
  const open = data.summary.openDecisions ?? 0;
  const ready = approved === lots.length && open === 0;
  return (
    <section
      className="card"
      aria-labelledby="finalize-heading"
      style={{ marginBottom: 'var(--space-4)' }}
    >
      <h2 id="finalize-heading" className="card-title">
        Finalize term
      </h2>
      <p className="muted">
        {ready
          ? 'All lots are approved and every decision is resolved.'
          : `Needs every lot approved (${approved} / ${lots.length}) and no open decisions (${open} open).`}
      </p>
      {finalize.isError && (
        <p role="alert" className="alert alert-error">
          <Icon name="x-circle" />
          <span>{finalize.error.message}</span>
        </p>
      )}
      {confirming ? (
        <div className="page-actions" style={{ marginTop: 'var(--space-3)' }}>
          <span>Finalizing makes this term read-only. Continue?</span>
          <button
            type="button"
            className="btn btn-primary"
            disabled={finalize.isPending}
            onClick={() =>
              finalize.mutate(
                { expectedVersion: data.version },
                { onSettled: () => setConfirming(false) },
              )
            }
          >
            <Icon name="lock" />
            {finalize.isPending ? 'Finalizing…' : 'Yes, finalize'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="btn btn-primary"
          style={{ marginTop: 'var(--space-3)' }}
          disabled={!ready}
          onClick={() => setConfirming(true)}
        >
          <Icon name="lock" />
          Finalize term
        </button>
      )}
    </section>
  );
}

/** E4-S1: the proposal overview — attention banner, term KPIs and one card per lot. */
export function TermDashboardPage() {
  const { termId } = useParams();
  const { data, isLoading, isError, error } = useAllocation(termId);
  const undo = useUndoMove(termId);

  if (isLoading) {
    return (
      <main>
        <LoadingState message="Loading the proposal…" />
      </main>
    );
  }

  if (isError) {
    return (
      <main>
        <PageHeader eyebrow="Term overview" title="Term dashboard" />
        {isNoAllocationError(error) ? (
          <NoAllocationState termId={termId} />
        ) : (
          <ErrorState message={error.message} />
        )}
      </main>
    );
  }

  const lots = Object.values(data.lots).sort(byAttention);
  const approved = lots.filter((l) => l.approval?.approved).length;

  return (
    <main>
      <PageHeader
        eyebrow="Term overview"
        title="Proposed allocation"
        sub={
          <>
            Last run {new Date(data.runAt).toLocaleString()} &middot;{' '}
            {data.termStatus === 'finalized'
              ? 'Finalized by the administrator.'
              : `Proposed — nothing is final until you approve each lot (${approved} / ${lots.length} approved) and finalize.`}
          </>
        }
        actions={
          <>
            {data.termStatus !== 'finalized' && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => undo.mutate()}
                disabled={undo.isPending}
              >
                <Icon name="undo" />
                {undo.isPending ? 'Undoing…' : 'Undo last move'}
              </button>
            )}
            <Link className="btn btn-secondary" to={`/terms/${termId}/audit`}>
              <Icon name="history" />
              Audit log
            </Link>
            <Link className="btn btn-secondary" to={`/terms/${termId}/campus`}>
              <Icon name="map" />
              Campus view
            </Link>
          </>
        }
      />
      {undo.isError && (
        <div style={{ marginBottom: 'var(--space-4)' }}>
          <ErrorState message={undo.error.message} />
        </div>
      )}
      {data.stale && (
        <div className="banner tone-risk" role="status" style={{ marginBottom: 'var(--space-4)' }}>
          <Icon name="alert-triangle" />
          <span>Lots were edited after this proposal was run. Re-run to use the new capacity.</span>
          <Link className="btn btn-secondary btn-sm" to={`/terms/${termId}/upload`}>
            Re-run
          </Link>
        </div>
      )}
      <FinalizePanel termId={termId} data={data} lots={lots} approved={approved} />
      {data.termStatus !== 'finalized' && (
        <AttentionBanner lots={lots} summary={data.summary} termId={termId} />
      )}
      <KpiStrip summary={data.summary} termId={termId} />
      <div className="section-head">
        <h2>Lots</h2>
        <span className="muted">Peak occupancy per shift against general capacity</span>
      </div>
      <ul className="lot-cards">
        {lots.map((lot) => (
          <LotCard
            key={lot.lotId}
            termId={termId}
            lot={lot}
            accessibilityOk={data.summary.accessibility.ok}
          />
        ))}
      </ul>
    </main>
  );
}
