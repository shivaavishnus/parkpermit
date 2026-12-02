import { Link, useParams } from 'react-router-dom';
import { isNoAllocationError, useAllocation } from '../api/allocation.js';
import { useUndoMove } from '../api/moves.js';
import { KpiStrip } from '../components/KpiStrip.jsx';
import { LotCard } from '../components/LotCard.jsx';

/** E4-S1: the proposal dashboard — term KPIs and one card per lot. */
export function TermDashboardPage() {
  const { termId } = useParams();
  const { data, isLoading, isError, error } = useAllocation(termId);
  const undo = useUndoMove(termId);

  if (isLoading) {
    return (
      <main>
        <p role="status">Loading the proposal…</p>
      </main>
    );
  }

  if (isError) {
    if (isNoAllocationError(error)) {
      return (
        <main>
          <h1>Term dashboard</h1>
          <p>No allocation has been run for this term yet.</p>
          <Link to={`/terms/${termId}/upload`}>Go to upload</Link>
        </main>
      );
    }
    return (
      <main>
        <h1>Term dashboard</h1>
        <p role="alert">{error.message}</p>
      </main>
    );
  }

  const lots = Object.values(data.lots).sort((a, b) => a.lotId.localeCompare(b.lotId));

  return (
    <main>
      <h1>Term dashboard</h1>
      <p>Proposed allocation &middot; last run {new Date(data.runAt).toLocaleString()}.</p>
      <p>
        <button type="button" onClick={() => undo.mutate()} disabled={undo.isPending}>
          {undo.isPending ? 'Undoing…' : 'Undo last move'}
        </button>
        {undo.isError && <span role="alert"> {undo.error.message}</span>}
      </p>
      <KpiStrip summary={data.summary} termId={termId} />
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
