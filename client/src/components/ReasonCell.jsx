import { useState } from 'react';
import { Icon } from './Icon.jsx';

/** E4-S4: the full shareable reason plus a keyboard-operable copy action announced to AT. */
export function ReasonCell({ reason, label }) {
  const [status, setStatus] = useState('idle');

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(reason);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  }

  return (
    <div className="reason-cell">
      <div className="reason-row">
        <p>{reason}</p>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-label={`Copy reason${label ? ` for ${label}` : ''}`}
          onClick={handleCopy}
        >
          <Icon name={status === 'copied' ? 'check' : 'copy'} />
          Copy
        </button>
      </div>
      <span role="status" className="copy-status">
        {status === 'copied' && 'Copied.'}
        {status === 'failed' && 'Could not copy. Select and copy the text manually.'}
      </span>
    </div>
  );
}
