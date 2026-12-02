import { useState } from 'react';

/** E4-S4: a keyboard-operable copy action per row, with feedback announced to AT. */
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
      <p>{reason}</p>
      <button type="button" onClick={handleCopy}>
        Copy reason{label ? ` for ${label}` : ''}
      </button>
      <span role="status">
        {status === 'copied' && 'Copied.'}
        {status === 'failed' && 'Could not copy. Select and copy the text manually.'}
      </span>
    </div>
  );
}
