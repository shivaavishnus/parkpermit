import { useRef, useState } from 'react';
import { useResolveDecision } from '../api/decisions.js';
import { Icon } from './Icon.jsx';
import { MoveDialog } from './MoveDialog.jsx';

const ACTIONS = {
  accept_suggestion: { label: 'Accept suggestion', hint: 'Place in the proposed lot.' },
  waitlist: { label: 'Keep unplaced (waitlist)', hint: 'Hold for a later term or vacancy.' },
  confirm_exclusion: { label: 'Confirm exclusion', hint: 'No permit this term.' },
  reinstate: { label: 'Reinstate', hint: 'Treat as active and allocate.' },
};

function availableActions(status) {
  if (status === 'excluded') return ['confirm_exclusion', 'reinstate'];
  if (status === 'suggested') return ['accept_suggestion', 'waitlist'];
  return ['waitlist']; // unplaced
}

/**
 * E5-S2: resolve one open decision with a required note. Moving an applicant opens the shared
 * E6 move sheet instead, since it needs the live before/after preview (DECISIONS.md checkpoint 6).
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
    <div className="decision-actions">
      <form onSubmit={handleSubmit} aria-label={`Resolve decision for ${item.appId}`}>
        <div className="field">
          <label htmlFor={`action-${item.appId}`}>Action</label>
          <select
            id={`action-${item.appId}`}
            className="select"
            value={action}
            onChange={(event) => setAction(event.target.value)}
            aria-describedby={`action-hint-${item.appId}`}
          >
            {actions.map((value) => (
              <option key={value} value={value}>
                {ACTIONS[value].label}
              </option>
            ))}
          </select>
          <span id={`action-hint-${item.appId}`} className="field-hint">
            {ACTIONS[action].hint}
          </span>
        </div>

        <div className="field">
          <label htmlFor={`note-${item.appId}`}>Note</label>
          <textarea
            id={`note-${item.appId}`}
            className="textarea"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Why — recorded in the audit log"
            required
          />
        </div>

        {resolve.isError && (
          <p role="alert" className="alert alert-error">
            <Icon name="x-circle" />
            <span>{resolve.error.message}</span>
          </p>
        )}

        <button type="submit" className="btn btn-primary" disabled={!canSubmit}>
          {resolve.isPending ? 'Saving…' : ACTIONS[action].label}
        </button>
      </form>

      <p className="divider-text">or</p>

      <button type="button" className="btn btn-secondary" onClick={openMove}>
        <Icon name="arrow-right" />
        {`Move ${item.appId}`}
      </button>

      {showMove && (
        <MoveDialog
          termId={termId}
          placement={item}
          triggerRef={moveTriggerRef}
          onClose={() => setShowMove(false)}
        />
      )}
    </div>
  );
}
