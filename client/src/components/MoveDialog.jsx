import { useEffect, useRef, useState } from 'react';
import { useAllocation } from '../api/allocation.js';
import { useCommitMove, usePreviewMove } from '../api/moves.js';
import { WINDOWS } from '../lib/labels.js';
import { pctLabel, poolStatus, ratio } from '../lib/status.js';
import { Icon } from './Icon.jsx';
import { ShiftMeter } from './OccupancyBars.jsx';
import { StatusBadge } from './StatusBadge.jsx';

const BAY_OPTIONS = [
  { value: '', label: 'Automatic (recommended)' },
  { value: 'general', label: 'General bay' },
  { value: 'accessible', label: 'Accessible bay' },
];

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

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

/** Before → after per shift window for one lot's vehicle pool; changed windows highlighted. */
function PoolCompare({ title, lotName, side }) {
  if (!side) return null;
  const { before, after } = side;
  return (
    <section className="compare-card" aria-label={`${title}: ${lotName}`}>
      <h3>
        {title} · {lotName}
        <span style={{ marginLeft: 'auto' }}>
          <StatusBadge status={poolStatus(after)} />
        </span>
      </h3>
      <ul className="compare-rows">
        {WINDOWS.map((w) => {
          const b = before.load[w.key] ?? 0;
          const a = after.load[w.key] ?? 0;
          return (
            <li key={w.key} className={`compare-row${a !== b ? ' changed' : ''}`}>
              <span>
                <strong>{w.name}</strong> <span className="muted">{w.hours}</span>
              </span>
              <ShiftMeter load={b} cap={before.generalCap} label={`${w.long} before`} />
              <ShiftMeter load={a} cap={after.generalCap} label={`${w.long} after`} />
              <span className="figures">
                {b} → <strong>{a}</strong> / {after.generalCap} ·{' '}
                {pctLabel(ratio(a, after.generalCap))}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * E6: move one applicant with a live before/after occupancy preview, in a side sheet so the
 * lot stays in view. `placement` needs `appId`, `lotId` (current, or null), `homeBlock` and
 * `prefs`. Accessible-bay rules are enforced by the server; there is no override for them.
 */
export function MoveDialog({ termId, placement, onClose, triggerRef }) {
  const [targetLotId, setTargetLotId] = useState('');
  const [bayType, setBayType] = useState('');
  const [note, setNote] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const headingRef = useRef(null);
  const dialogRef = useRef(null);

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

  /** Esc closes; Tab cycles within the sheet (focus trap). */
  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      handleClose();
      return;
    }
    if (event.key !== 'Tab' || !dialogRef.current) return;
    const items = Array.from(dialogRef.current.querySelectorAll(FOCUSABLE));
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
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

  const lotsById = allocation.data?.lots ?? {};
  const lots = allocation.data ? sortTargets(Object.values(lotsById), placement) : [];
  const nameOf = (lotId) => lotsById[lotId]?.name ?? lotId;
  const result = preview.data;
  const nonHolder = placement.accessibility === false;
  const canSubmit =
    Boolean(targetLotId) &&
    note.trim().length > 0 &&
    result?.allowed &&
    (!result?.requiresOverride || overrideReason.trim().length > 0) &&
    !commit.isPending;

  return (
    <>
      <div className="sheet-backdrop" onClick={handleClose} aria-hidden="true" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="move-dialog-heading"
        className="move-dialog"
        onKeyDown={handleKeyDown}
      >
        <div className="sheet-head">
          <span className="block-badge" aria-hidden="true">
            <Icon name="arrow-right" />
          </span>
          <div>
            <h2 id="move-dialog-heading" tabIndex={-1} ref={headingRef}>
              Move {placement.appId}
            </h2>
            <p className="muted" style={{ fontSize: 'var(--text-sm)' }}>
              Currently {placement.lotId ? nameOf(placement.lotId) : 'not placed'}
              {placement.shift ? ` · ${placement.shift} shift` : ''}
            </p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={handleClose} aria-label="Close">
            <Icon name="x" />
          </button>
        </div>

        <form className="sheet-body" onSubmit={handleSubmit} id="move-form">
          <div className="grid-2" style={{ gap: 'var(--space-4)' }}>
            <div className="field">
              <label htmlFor="move-target-lot">Target lot</label>
              <select
                id="move-target-lot"
                className="select"
                value={targetLotId}
                onChange={(event) => setTargetLotId(event.target.value)}
              >
                <option value="">Choose a lot</option>
                {lots.map((lot) => (
                  <option
                    key={lot.lotId}
                    value={lot.lotId}
                    disabled={lot.lotId === placement.lotId}
                  >
                    {lot.name}
                    {(placement.prefs ?? []).includes(lot.lotId) ? ' (your choice)' : ''}
                    {placement.homeBlock && lot.distances?.[placement.homeBlock] != null
                      ? ` — ${lot.distances[placement.homeBlock]} m`
                      : ''}
                  </option>
                ))}
              </select>
              <span className="field-hint">Chosen lots first, then nearest to the home block.</span>
            </div>

            <div className="field">
              <label htmlFor="move-bay-type">Bay type</label>
              <select
                id="move-bay-type"
                className="select"
                value={bayType}
                onChange={(event) => setBayType(event.target.value)}
                aria-describedby={nonHolder ? 'move-bay-hint' : undefined}
              >
                {BAY_OPTIONS.map((option) => (
                  <option
                    key={option.value}
                    value={option.value}
                    disabled={nonHolder && option.value === 'accessible'}
                  >
                    {option.label}
                  </option>
                ))}
              </select>
              {nonHolder && (
                <span id="move-bay-hint" className="field-hint">
                  Only accessibility permit holders can use accessible bays.
                </span>
              )}
            </div>
          </div>

          <div aria-live="polite" className="stack">
            {!targetLotId && (
              <p className="alert alert-info">
                <Icon name="info" />
                <span>Choose a target lot to preview occupancy before and after the move.</span>
              </p>
            )}
            {targetLotId && preview.isFetching && (
              <p role="status" className="muted">
                Checking…
              </p>
            )}
            {targetLotId && result && (
              <>
                <div className="compare">
                  <PoolCompare
                    title="From"
                    lotName={nameOf(result.source?.lotId)}
                    side={result.source}
                  />
                  <PoolCompare
                    title="To"
                    lotName={nameOf(result.target?.lotId)}
                    side={result.target}
                  />
                </div>
                {result.warnings.length > 0 && (
                  <ul className="msg-list">
                    {result.warnings.map((warning) => (
                      <li key={warning} className="alert alert-warn">
                        <Icon name="alert-triangle" />
                        <span>{warning}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {result.blocking.length > 0 && (
                  <ul className="msg-list" role="alert">
                    {result.blocking.map((message) => (
                      <li key={message} className="alert alert-error">
                        <Icon name="x-circle" />
                        <span>{message}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {result.allowed && result.blocking.length === 0 && result.warnings.length === 0 && (
                  <p className="alert alert-ok">
                    <Icon name="check-circle" />
                    <span>All checks pass for this move.</span>
                  </p>
                )}
              </>
            )}
          </div>

          {result?.requiresOverride && (
            <div className="field">
              <label htmlFor="move-override-reason">
                Override reason (required: target lot would exceed general capacity)
              </label>
              <input
                id="move-override-reason"
                className="input"
                value={overrideReason}
                onChange={(event) => setOverrideReason(event.target.value)}
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="move-note">Note</label>
            <textarea
              id="move-note"
              className="textarea"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              required
            />
            <span className="field-hint">Recorded in the audit log with the move.</span>
          </div>

          {commit.isError && (
            <p role="alert" className="alert alert-error">
              <Icon name="x-circle" />
              <span>{commit.error.message}</span>
            </p>
          )}
        </form>

        <div className="sheet-foot">
          <button type="button" className="btn btn-secondary" onClick={handleClose}>
            Cancel
          </button>
          <button type="submit" form="move-form" className="btn btn-primary" disabled={!canSubmit}>
            {commit.isPending ? 'Moving…' : 'Confirm move'}
          </button>
        </div>
      </div>
    </>
  );
}
