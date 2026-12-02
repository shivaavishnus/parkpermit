import { useRef, useState } from 'react';
import { useResolveDecision } from '../api/decisions.js';
import { MoveDialog } from './MoveDialog.jsx';

const ACTION_LABELS = {
  accept_suggestion: 'Accept suggestion',
  waitlist: 'Keep unplaced (waitlist)',
  confirm_exclusion: 'Confirm exclusion',
  reinstate: 'Reinstate',
};

function availableActions(status) {
  if (status === 'excluded') return ['confirm_exclusion', 'reinstate'];
  if (status === 'suggested') return ['accept_suggestion', 'waitlist'];
  return ['waitlist']; // unplaced
}

/**
 * E5-S2: resolve one open decision with a required note. Moving an applicant (also listed as
 * a decision action in APP_FLOW.md) opens the shared E6 Move dialog instead of this form, since
 * it needs the live before/after preview — see DECISIONS.md checkpoint 6.
 */
export function DecisionActions({ termId, item }) {
  const actions = availableActions(item.status);
  const [action, setAction] = useState(actions[0]);
  const [note, setNote] = useState('');
  const [showMove, setShowMove] = useState(false);
  const moveTriggerRef = useRef(null);
  const resolve = useResolveDecision(termId);

  function handleSubmit(event) {
    event.preventDefault();
    resolve.mutate({ appId: item.appId, action, note }, { onSuccess: () => setNote('') });
  }

  function openMove(event) {
    moveTriggerRef.current = event.currentTarget;
    setShowMove(true);
  }

  const canSubmit = note.trim().length > 0 && !resolve.isPending;

  return (
    <>
      <form onSubmit={handleSubmit} aria-label={`Resolve decision for ${item.appId}`}>
        <div>
          <label htmlFor={`action-${item.appId}`}>Action</label>
          <select
            id={`action-${item.appId}`}
            value={action}
            onChange={(event) => setAction(event.target.value)}
          >
            {actions.map((value) => (
              <option key={value} value={value}>
                {ACTION_LABELS[value]}
              </option>
            ))}
          </select>
        </div>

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

      <button type="button" onClick={openMove}>
        Move {item.appId}
      </button>

      {showMove && (
        <MoveDialog
          termId={termId}
          placement={item}
          triggerRef={moveTriggerRef}
          onClose={() => setShowMove(false)}
        />
      )}
    </>
  );
}
