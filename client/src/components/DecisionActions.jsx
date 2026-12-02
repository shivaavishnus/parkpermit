import { useState } from 'react';
import { ApiRequestError } from '../api/client.js';
import { useResolveDecision } from '../api/decisions.js';

const ACTION_LABELS = {
  accept_suggestion: 'Accept suggestion',
  move: 'Move',
  waitlist: 'Keep unplaced (waitlist)',
  confirm_exclusion: 'Confirm exclusion',
  reinstate: 'Reinstate',
};

function availableActions(status) {
  if (status === 'excluded') return ['confirm_exclusion', 'reinstate'];
  if (status === 'suggested') return ['accept_suggestion', 'move', 'waitlist'];
  return ['move', 'waitlist']; // unplaced
}

/** E5-S2: resolve one open decision with a required note; a move also needs a target lot. */
export function DecisionActions({ termId, item, lots }) {
  const actions = availableActions(item.status);
  const [action, setAction] = useState(actions[0]);
  const [note, setNote] = useState('');
  const [targetLotId, setTargetLotId] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [needsOverride, setNeedsOverride] = useState(false);
  const resolve = useResolveDecision(termId);

  function handleActionChange(event) {
    setAction(event.target.value);
    setNeedsOverride(false);
    setOverrideReason('');
  }

  function handleSubmit(event) {
    event.preventDefault();
    const body = { appId: item.appId, action, note };
    if (action === 'move') {
      body.targetLotId = targetLotId;
      if (overrideReason.trim()) body.overrideReason = overrideReason;
    }
    resolve.mutate(body, {
      onSuccess: () => {
        setNote('');
        setOverrideReason('');
        setNeedsOverride(false);
      },
      onError: (error) => {
        if (
          action === 'move' &&
          error instanceof ApiRequestError &&
          /override reason/i.test(error.message)
        ) {
          setNeedsOverride(true);
        }
      },
    });
  }

  const canSubmit =
    note.trim().length > 0 && (action !== 'move' || targetLotId) && !resolve.isPending;

  return (
    <form onSubmit={handleSubmit} aria-label={`Resolve decision for ${item.appId}`}>
      <div>
        <label htmlFor={`action-${item.appId}`}>Action</label>
        <select id={`action-${item.appId}`} value={action} onChange={handleActionChange}>
          {actions.map((value) => (
            <option key={value} value={value}>
              {ACTION_LABELS[value]}
            </option>
          ))}
        </select>
      </div>

      {action === 'move' && (
        <div>
          <label htmlFor={`target-lot-${item.appId}`}>Target lot</label>
          <select
            id={`target-lot-${item.appId}`}
            value={targetLotId}
            onChange={(event) => setTargetLotId(event.target.value)}
          >
            <option value="">Choose a lot</option>
            {lots.map((lot) => (
              <option key={lot.lotId} value={lot.lotId}>
                {lot.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {needsOverride && (
        <div>
          <label htmlFor={`override-${item.appId}`}>
            Override reason (required: target lot would exceed general capacity)
          </label>
          <input
            id={`override-${item.appId}`}
            value={overrideReason}
            onChange={(event) => setOverrideReason(event.target.value)}
          />
        </div>
      )}

      <div>
        <label htmlFor={`note-${item.appId}`}>Note</label>
        <textarea
          id={`note-${item.appId}`}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          required
        />
      </div>

      {resolve.isError && <p role="alert">{resolve.error.message}</p>}

      <button type="submit" disabled={!canSubmit}>
        {resolve.isPending ? 'Saving…' : ACTION_LABELS[action]}
      </button>
    </form>
  );
}
