import { useEffect, useRef, useState } from 'react';
import { useAllocation } from '../api/allocation.js';
import { useCommitMove, usePreviewMove } from '../api/moves.js';
import { OccupancyBars } from './OccupancyBars.jsx';

const BAY_OPTIONS = [
  { value: '', label: 'Automatic (recommended)' },
  { value: 'general', label: 'General bay' },
  { value: 'accessible', label: 'Accessible bay' },
];

/** The applicant's own choices first, then the rest by distance from their home block. */
function sortTargets(lots, placement) {
  const prefRank = new Map((placement.prefs ?? []).map((lotId, i) => [lotId, i]));
  return [...lots].sort((a, b) => {
    const rankA = prefRank.has(a.lotId) ? prefRank.get(a.lotId) : Infinity;
    const rankB = prefRank.has(b.lotId) ? prefRank.get(b.lotId) : Infinity;
    if (rankA !== rankB) return rankA - rankB;
    const distA = a.distances?.[placement.homeBlock] ?? Infinity;
    const distB = b.distances?.[placement.homeBlock] ?? Infinity;
    return distA - distB;
  });
}

/**
 * E6: move one applicant with a live before/after occupancy preview (APP_FLOW.md's Move
 * dialog). `placement` needs `appId`, `lotId` (current, or null), `homeBlock` and `prefs` —
 * the shape `getLotDetail`/`listDecisions` already enrich placements with.
 */
export function MoveDialog({ termId, placement, onClose, triggerRef }) {
  const [targetLotId, setTargetLotId] = useState('');
  const [bayType, setBayType] = useState('');
  const [note, setNote] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const headingRef = useRef(null);

  const allocation = useAllocation(termId);
  const preview = usePreviewMove(termId, {
    appId: placement.appId,
    targetLotId,
    bayType: bayType || undefined,
  });
  const commit = useCommitMove(termId);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  function handleClose() {
    onClose();
    triggerRef?.current?.focus();
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') handleClose();
  }

  function handleSubmit(event) {
    event.preventDefault();
    commit.mutate(
      {
        appId: placement.appId,
        targetLotId,
        bayType: bayType || undefined,
        note,
        overrideReason: overrideReason.trim() ? overrideReason : undefined,
        expectedVersion: allocation.data?.version,
      },
      { onSuccess: handleClose },
    );
  }

  const lots = allocation.data ? sortTargets(Object.values(allocation.data.lots), placement) : [];
  const result = preview.data;
  const canSubmit =
    Boolean(targetLotId) &&
    note.trim().length > 0 &&
    result?.allowed &&
    (!result?.requiresOverride || overrideReason.trim().length > 0) &&
    !commit.isPending;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="move-dialog-heading"
      className="move-dialog"
      onKeyDown={handleKeyDown}
    >
      <h2 id="move-dialog-heading" tabIndex={-1} ref={headingRef}>
        Move {placement.appId}
      </h2>

      <form onSubmit={handleSubmit}>
        <div>
          <label htmlFor="move-target-lot">Target lot</label>
          <select
            id="move-target-lot"
            value={targetLotId}
            onChange={(event) => setTargetLotId(event.target.value)}
          >
            <option value="">Choose a lot</option>
            {lots.map((lot) => (
              <option key={lot.lotId} value={lot.lotId} disabled={lot.lotId === placement.lotId}>
                {lot.name}
                {(placement.prefs ?? []).includes(lot.lotId) ? ' (your choice)' : ''}
                {placement.homeBlock && lot.distances?.[placement.homeBlock] != null
                  ? ` — ${lot.distances[placement.homeBlock]} m`
                  : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="move-bay-type">Bay type</label>
          <select
            id="move-bay-type"
            value={bayType}
            onChange={(event) => setBayType(event.target.value)}
          >
            {BAY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        {targetLotId && (
          <div aria-live="polite">
            {preview.isFetching && <p role="status">Checking…</p>}
            {result && (
              <>
                {result.source && (
                  <>
                    <OccupancyBars label="Source lot · before" pool={result.source.before} />
                    <OccupancyBars label="Source lot · after" pool={result.source.after} />
                  </>
                )}
                {result.target && (
                  <>
                    <OccupancyBars label="Target lot · before" pool={result.target.before} />
                    <OccupancyBars label="Target lot · after" pool={result.target.after} />
                  </>
                )}
                {result.warnings.map((warning) => (
                  <p key={warning}>⚠ {warning}</p>
                ))}
                {result.blocking.length > 0 && <p role="alert">{result.blocking.join(' ')}</p>}
              </>
            )}
          </div>
        )}

        {result?.requiresOverride && (
          <div>
            <label htmlFor="move-override-reason">
              Override reason (required: target lot would exceed general capacity)
            </label>
            <input
              id="move-override-reason"
              value={overrideReason}
              onChange={(event) => setOverrideReason(event.target.value)}
            />
          </div>
        )}

        <div>
          <label htmlFor="move-note">Note</label>
          <textarea
            id="move-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            required
          />
        </div>

        {commit.isError && <p role="alert">{commit.error.message}</p>}

        <button type="submit" disabled={!canSubmit}>
          {commit.isPending ? 'Moving…' : 'Confirm move'}
        </button>
        <button type="button" onClick={handleClose}>
          Cancel
        </button>
      </form>
    </div>
  );
}
